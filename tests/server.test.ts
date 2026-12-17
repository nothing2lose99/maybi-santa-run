import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../shared/game.config.ts';
import { PERFECT_BOT, playWithBot } from '../shared/sim/bot.ts';
import { boxesForCandies } from '../shared/rules.ts';
import { replayRun, RUN_TICKS } from '../shared/sim/run-sim.ts';
import { createApp, type AppOptions } from '../server/app.ts';
import { SqliteOrderMatcher } from '../server/order-matcher.ts';
import type { SheetRow } from '../server/sheet-sync.ts';
import { SqliteRepo } from '../server/sqlite-repo.ts';
import { FixedVoucherProvider, PoolVoucherProvider, type VoucherSender } from '../server/vouchers.ts';

let now: number, server: Server, base: string, repo: SqliteRepo, ctx: ReturnType<typeof createApp>;
const DEV = 'test-device-0000001';
/** Không phải đường chạy nào cũng đủ kẹo cho 3 hộp: cố định một đường mà bot hoàn hảo đạt mốc cao nhất. */
let seed = 1;
while (playWithBot(seed, PERFECT_BOT).score < GAME_CONFIG.milestones.at(-1)!.candies) seed++;
const random = () => seed / 2 ** 32;

async function boot(over: Partial<AppOptions> = {}) {
  repo = new SqliteRepo(':memory:');
  ctx = createApp({ repo, provider: new FixedVoucherProvider(), sender: { send: async () => ({ ok: true }) }, now: () => now, random, allowedOrigins: ['https://maybi.com'], ...over });
  server = await new Promise((r) => { const s = ctx.app.listen(0, () => r(s)); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}
const call = async (method: string, path: string, body?: unknown, dev = DEV) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'X-Device-Id': dev }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
/** Chơi thật một lượt bằng bot rồi nộp log. */
async function playRun(tamper: (b: Record<string, unknown>) => Record<string, unknown> = (b) => b, waitMs = 60_000) {
  const start = (await call('POST', '/run/start', { configVersion: GAME_CONFIG.version })).body;
  const sim = playWithBot(start.seed, PERFECT_BOT);
  now += waitMs;
  return { sim, res: await call('POST', '/run/finish', tamper({ runId: start.runId, candies: sim.candies, durationMs: 60_000, inputs: sim.log })) };
}

beforeEach(() => { now = Date.parse('2026-12-20T03:00:00Z'); });
afterEach(async () => { await new Promise((r) => server.close(r)); repo.close(); });

describe('API', () => {
  it('đi hết luồng: chơi → khui → đổi voucher → hiện mã', async () => {
    await boot();
    const { sim, res } = await playRun();
    expect(res.body).toMatchObject({ candies: sim.candies, newBoxes: 3, state: { turnsLeft: 2 } });
    const day = res.body.state.day;
    for (let i = 0; i < 3; i++) expect((await call('POST', '/box/open', { day, index: i })).status).toBe(200);
    const body = { day, type: 'voucher', name: 'An', phone: '0912345678', idempotencyKey: 'k1' };
    const [c1, c2] = await Promise.all([call('POST', '/claim', body), call('POST', '/claim', body)]);
    expect([c1.status, c2.status]).toEqual([200, 200]);
    expect(Number(repo.db.prepare('SELECT COUNT(*) n FROM claims').get()!.n)).toBe(1);
    expect(c1.body.claim).toMatchObject({ voucherStatus: 'shown', voucherCode: 'K7X9P2M4' });
    expect((await call('GET', '/state')).body.claim.voucherCode).toBe('K7X9P2M4'); // tải lại trang vẫn xem được
  });

  it('khai khống kẹo: server dùng số tự chấm lại', async () => {
    await boot();
    const { res } = await playRun((b) => ({ ...b, candies: 999, inputs: [] }));
    expect(res.status).toBe(200);
    expect(res.body.candies).toBeLessThan(70);
  });

  it('hết mạng: lượt bị trừ, chỉ tính số kẹo server tự chấm; hộp đã có giữ nguyên', async () => {
    await boot();
    const idle = replayRun(seed, [])!; // đứng yên → va 3 lần
    expect(idle.ticks).toBeLessThan(RUN_TICKS);
    const boxes = boxesForCandies(idle.candies);
    expect(boxes).toBeLessThan(3);
    const dead = (await playRun((b) => ({ ...b, candies: 80, inputs: [] }))).res.body;
    expect(dead).toMatchObject({ candies: idle.candies, newBoxes: boxes, state: { turnsLeft: 2 } });
    expect((await playRun()).res.body).toMatchObject({ newBoxes: 3 - boxes, state: { turnsLeft: 1 } });
    expect((await playRun((b) => ({ ...b, inputs: [] }))).res.body).toMatchObject({ newBoxes: 0, state: { turnsLeft: 0, boxes: [{}, {}, {}] } });
  });

  it('nộp kết quả quá sớm hoặc log hỏng bị từ chối', async () => {
    await boot();
    expect((await playRun((b) => b, 5_000)).res).toMatchObject({ status: 422, body: { error: 'INVALID_RUN' } });
    expect((await playRun((b) => ({ ...b, inputs: 'hack' }))).res.status).toBe(422);
  });

  it('thiếu device id, JSON hỏng, đường dẫn lạ → 400', async () => {
    await boot();
    expect((await call('GET', '/state', undefined, 'x')).status).toBe(400);
    expect((await call('GET', '/khong-co')).status).toBe(400);
    const r = await fetch(base + '/claim', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Device-Id': DEV }, body: '{hỏng' });
    expect(r.status).toBe(400);
  });

  it('rate limit và CORS', async () => {
    await boot({ ratePerMinute: 3 });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await call('GET', '/state')).status);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
    const cors = async (origin: string) => (await fetch(base + '/state', { method: 'OPTIONS', headers: { Origin: origin } })).headers.get('access-control-allow-origin');
    expect(await cors('https://maybi.com')).toBe('https://maybi.com');
    expect(await cors('https://evil.example')).toBeNull();
  });
});

describe('voucher', () => {
  async function claimVoucher() {
    const { res } = await playRun();
    const day = res.body.state.day;
    for (const b of res.body.state.boxes) await call('POST', '/box/open', { day, index: b.index });
    return call('POST', '/claim', { day, type: 'voucher', name: 'An', phone: '0912345678', idempotencyKey: 'k1' });
  }

  it('gửi lỗi thì giữ nguyên mã để gửi lại, chỉ "sent" khi kênh báo thành công', async () => {
    const sent: string[] = [];
    let fail = true;
    const sender: VoucherSender = { send: async (m) => { sent.push(m.code); return fail ? { ok: false, error: 'timeout' } : { ok: true }; } };
    await boot({ sender, showVoucherCode: false });
    expect((await claimVoucher()).body.claim.voucherCode).toBeNull(); // gửi qua kênh riêng thì không lộ mã ra màn hình
    await ctx.outbox.flush();
    expect((await call('GET', '/state')).body.claim.voucherStatus).toBe('pending');
    fail = false;
    await ctx.outbox.flush();
    await ctx.outbox.flush();
    expect((await call('GET', '/state')).body.claim.voucherStatus).toBe('sent');
    expect(new Set(sent).size).toBe(1);
  });

  it('chốt xong thì tự ghi sang Google Sheet; Sheet lỗi không ảnh hưởng khách', async () => {
    const rows: SheetRow[] = [];
    let fail = true;
    await boot({ sheet: async (r) => { if (fail) throw new Error('Google lỗi'); rows.push(...r); } });
    expect((await claimVoucher()).status).toBe(200);
    fail = false;
    await ctx.flush();
    expect(rows).toMatchObject([{ name: 'An', phone: '0912345678', choice: 'Voucher 50K', voucherStatus: 'Đã hiện mã' }]);
  });

  it('kho mã: gán mã thật; hết mã thì báo lỗi và không ghi nhận chốt', async () => {
    await boot();
    const pool = new PoolVoucherProvider(repo);
    await new Promise((r) => server.close(r));
    ctx = createApp({ repo, provider: pool, sender: { send: async () => ({ ok: true }) }, now: () => now, random });
    server = await new Promise((r) => { const s = ctx.app.listen(0, () => r(s)); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    expect(await claimVoucher()).toMatchObject({ status: 503, body: { error: 'VOUCHER_UNAVAILABLE' } });
    expect((await call('GET', '/state')).body.claim).toBeNull();
    repo.db.exec("INSERT INTO voucher_pool (code) VALUES ('REAL-1')");
    const day = (await call('GET', '/state')).body.day;
    expect((await call('POST', '/claim', { day, type: 'voucher', name: 'An', phone: '0912345678', idempotencyKey: 'k2' })).status).toBe(200);
    expect(repo.claimByPhone('0912345678', day)?.voucherCode).toBe('REAL-1');
  });
});

describe('OrderMatcher (stub)', () => {
  it('gắn quà vào đúng một đơn cùng SĐT', async () => {
    await boot();
    const { res } = await playRun();
    const day = res.body.state.day;
    for (const b of res.body.state.boxes) await call('POST', '/box/open', { day, index: b.index });
    await call('POST', '/claim', { day, type: 'gift', name: 'An', phone: '0912345678', idempotencyKey: 'k1' });
    const order = { id: 'HRV-1', phone: '0912345678', totalVnd: 1, createdAt: now + 1, cancelled: false };
    expect(new SqliteOrderMatcher(repo).match(order)).toHaveLength(0); // chưa chốt điều kiện → không cấp
    const m = new SqliteOrderMatcher(repo, () => true);
    expect(m.match(order)).toHaveLength(3);
    expect(m.match({ ...order, id: 'HRV-2' })).toHaveLength(0);
  });
});
