import { beforeEach, describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../shared/game.config.ts';
import { GIFTS, type Gift } from '../shared/gifts.ts';
import { MemoryRepo } from '../shared/memory-repo.ts';
import { RewardCore, type RewardRepo } from '../shared/reward-core.ts';
import { createRng } from '../shared/rng.ts';
import { GameError, type ClaimInput, type OutOfStockDetails } from '../shared/types.ts';
import { SqliteRepo } from '../server/sqlite-repo.ts';

const V = GAME_CONFIG.version;
const A = 'device-aaaaaaaaaaaa', B = 'device-bbbbbbbbbbbb';

// Mọi luật phải đúng trên cả hai kho dữ liệu.
describe.each<[string, () => RewardRepo]>([['memory', () => new MemoryRepo()], ['sqlite', () => new SqliteRepo(':memory:')]])('luật thưởng (%s)', (_n, makeRepo) => {
  let now: number, n: number, core: RewardCore, repo: RewardRepo, gifts: Gift[], codes: number;
  const at = (iso: string) => { now = Date.parse(iso); };

  beforeEach(() => {
    at('2026-12-20T03:00:00Z');
    n = 0; codes = 0;
    repo = makeRepo();
    gifts = structuredClone(GIFTS);
    core = new RewardCore({ repo, gifts, now: () => now, random: createRng(42), newId: () => `id-${n++}`, issueVoucherCode: () => `CODE-${++codes}`, showVoucherCode: true, trustClient: () => true });
  });

  const play = (dev: string, candies: number) => core.finishRun(dev, { runId: core.startRun(dev, V).runId, candies, durationMs: 60000, inputs: [] });
  const openAll = (dev: string) => { const s = core.getState(dev); return s.boxes.map((b) => core.openBox(dev, s.day, b.index).gift.id); };
  const claim = (dev: string, over: Partial<ClaimInput> = {}) => core.claim(dev, { day: core.getState(dev).day, type: 'gift', name: 'An', phone: '0912345678', idempotencyKey: `${dev}-k`, ...over });
  const code = (fn: () => unknown): string => { try { fn(); } catch (e) { return (e as GameError).code; } return 'OK'; };
  const stock = (id: string, quantity: number) => { gifts.find((g) => g.id === id)!.variants = [{ id: 'M', label: 'M', quantity }]; };

  it('3 lượt/ngày, reset lúc 00:00 giờ VN', () => {
    at('2026-12-20T16:58:00Z');
    for (let i = 0; i < 3; i++) play(A, 5);
    expect(core.getState(A).turnsLeft).toBe(0);
    expect(code(() => core.startRun(A, V))).toBe('NO_TURNS');
    at('2026-12-20T17:00:00Z');
    expect(core.getState(A)).toMatchObject({ day: '2026-12-21', turnsLeft: 3, bestCandies: 0 });
  });

  it('54 → 72 → 40: giữ 2 món đã khui, thêm 1 hộp, giữ kết quả 72', () => {
    expect(play(A, 54).state.boxes).toHaveLength(2);
    const first = openAll(A);
    const up = play(A, 72);
    expect(up.newBoxes).toBe(1);
    expect(up.state.boxes.map((b) => b.gift?.id ?? null)).toEqual([...first, null]);
    const low = play(A, 40);
    expect(low).toMatchObject({ candies: 40, newBoxes: 0, state: { bestCandies: 72 } });
    expect(low.state.boxes).toHaveLength(3);
  });

  it('khui lại luôn ra đúng quà cũ, không trùng mẫu trong bộ, không khui hộp chưa có', () => {
    play(A, 70);
    const ids = openAll(A);
    expect(openAll(A)).toEqual(ids);
    expect(new Set(ids).size).toBe(3);
    expect(code(() => core.openBox(A, core.getState(A).day, 3))).toBe('BOX_LOCKED');
  });

  it('phải khui hết hộp mới được chốt; dưới 20 kẹo không có gì để chốt', () => {
    play(A, 19);
    expect(code(() => claim(A))).toBe('NO_REWARD');
    play(A, 50);
    core.openBox(A, core.getState(A).day, 0);
    expect(code(() => claim(A))).toBe('BOXES_NOT_OPENED');
  });

  it('validate họ tên và SĐT', () => {
    play(A, 20); openAll(A);
    expect(code(() => claim(A, { name: ' ' }))).toBe('INVALID_NAME');
    expect(code(() => claim(A, { phone: '0123' }))).toBe('INVALID_PHONE');
  });

  it('gửi lại form trả về lần chốt cũ, không đổi được từ quà sang voucher', () => {
    play(A, 50); openAll(A);
    const first = claim(A);
    expect(first).toMatchObject({ alreadyClaimed: false, claim: { type: 'gift' } });
    expect(first.claim.gifts).toHaveLength(2);
    expect(claim(A).alreadyClaimed).toBe(false); // cùng khoá = retry do mất mạng
    const other = claim(A, { type: 'voucher', idempotencyKey: 'khac', phone: '0987654321' });
    expect(other).toMatchObject({ alreadyClaimed: true, claim: { type: 'gift' } });
    expect(codes).toBe(0);
  });

  it('mỗi SĐT chốt 1 lần/ngày kể cả từ thiết bị khác và khi nhập +84; hôm sau chốt lại được', () => {
    play(A, 20); openAll(A); claim(A, { type: 'voucher' });
    play(B, 70); openAll(B);
    const dup = claim(B, { phone: '+84 912 345 678' });
    expect(dup).toMatchObject({ alreadyClaimed: true, claim: { type: 'voucher', voucherStatus: 'shown', voucherCode: null }, state: { claim: null } }); // không lộ mã cho thiết bị khác
    expect(claim(B, { phone: '0387654321', idempotencyKey: 'b2' }).alreadyClaimed).toBe(false);
    at('2026-12-21T03:00:00Z');
    play(A, 20); openAll(A);
    expect(claim(A, { idempotencyKey: 'ngay-moi' }).alreadyClaimed).toBe(false);
  });

  it('đổi voucher cấp đúng 1 mã cho cả bộ 3 hộp', () => {
    play(A, 80); openAll(A);
    expect(claim(A, { type: 'voucher' }).claim).toMatchObject({ voucherStatus: 'shown', voucherCode: 'CODE-1', gifts: [] });
    expect(claim(A, { type: 'voucher' }).claim.voucherCode).toBe('CODE-1');
    expect(codes).toBe(1);
  });

  it('sau khi chốt vẫn chơi được nhưng bộ quà bị khoá', () => {
    play(A, 20); openAll(A); claim(A);
    const r = play(A, 90);
    expect(r).toMatchObject({ newBoxes: 0, state: { bestCandies: 90, turnsLeft: 1 } });
    expect(r.state.boxes).toHaveLength(1);
  });

  it('hết hàng lúc chốt: báo rõ hộp nào, không giữ tồn dở dang, cho chọn mẫu khác', () => {
    play(A, 50);
    const [g0, g1] = openAll(A);
    stock(g0, 1); stock(g1, 0);
    let err!: GameError;
    try { claim(A); } catch (e) { err = e as GameError; }
    expect(err.code).toBe('OUT_OF_STOCK');
    const d = err.details as OutOfStockDetails;
    expect(d.missing).toEqual([1]);
    expect(d.alternatives.map((g) => g.id)).not.toContain(g0);
    expect(repo.reservedCount(g0, 'M')).toBe(0);
    const ok = claim(A, { replacements: { 1: d.alternatives[0].id } });
    expect(ok.claim.gifts.map((g) => g.id)).toEqual([g0, d.alternatives[0].id]);
    expect(repo.reservedCount(g0, 'M')).toBe(1);
  });

  it('không cho tự đổi mẫu khi mẫu đã khui vẫn còn hàng', () => {
    play(A, 20);
    const [g0] = openAll(A);
    const other = gifts.find((g) => g.id !== g0)!.id;
    expect(claim(A, { replacements: { 0: other } }).claim.gifts[0].id).toBe(g0);
  });

  it('lượt vắt qua nửa đêm tính cho ngày bắt đầu, có 30 phút để chốt', () => {
    at('2026-12-20T16:59:30Z');
    const run = core.startRun(A, V);
    at('2026-12-20T17:00:30Z');
    const r = core.finishRun(A, { runId: run.runId, candies: 25, durationMs: 60000, inputs: [] });
    expect(r.state).toMatchObject({ day: '2026-12-20', bestCandies: 25 });
    core.openBox(A, r.state.day, 0);
    at('2026-12-20T17:31:00Z');
    expect(code(() => claim(A, { day: '2026-12-20' }))).toBe('DAY_CLOSED');
    at('2026-12-20T17:29:00Z');
    expect(code(() => claim(A, { day: '2026-12-20' }))).toBe('OK');
  });

  it('gửi kết quả hai lần chỉ tính một; không nhận runId của thiết bị khác', () => {
    const { runId } = core.startRun(A, V);
    const input = { runId, candies: 30, durationMs: 60000, inputs: [] };
    core.finishRun(A, input);
    expect(core.finishRun(A, { ...input, candies: 99 }).candies).toBe(30);
    expect(code(() => core.finishRun(B, input))).toBe('INVALID_RUN');
    expect(code(() => core.startRun(A, V + 1))).toBe('GAME_UPDATED');
  });
});
