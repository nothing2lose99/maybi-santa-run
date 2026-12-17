import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GIFTS } from '../shared/gifts.ts';
import type { ClaimRecord } from '../shared/reward-core.ts';
import { appsScriptWriter, SheetSync, type SheetRow } from '../server/sheet-sync.ts';
import { SqliteRepo } from '../server/sqlite-repo.ts';

type Cell = string | number | Date;

/** Chạy đúng file .gs sẽ dán lên Google, với bản giả của các dịch vụ Apps Script mà nó dùng. */
function fakeAppsScript() {
  const cells: Cell[][] = [];
  const props = new Map<string, string>();
  const logs: string[] = [];
  // Giống Google Sheet: dấu ' ở đầu nghĩa là "đây là chữ"; không có thì chuỗi số mất số 0 đầu.
  const enter = (v: unknown): Cell => {
    if (Object.prototype.toString.call(v) === '[object Date]') return v as Date;
    const s = String(v);
    if (s.startsWith("'")) return s.slice(1);
    if (s.startsWith('=')) return '#CÔNG_THỨC';
    return /^\d+$/.test(s) ? Number(s) : s;
  };
  let exists = false;
  const sheet = {
    getLastRow: () => cells.length,
    appendRow: (r: unknown[]) => { cells.push(r.map(enter)); },
    setFrozenRows: () => {},
    getRange: (row: number, col: number, n = 1, m = 1) => ({
      getValues: () => cells.slice(row - 1, row - 1 + n).map((r) => r.slice(col - 1, col - 1 + m)),
      setValue: (v: unknown) => { cells[row - 1][col - 1] = enter(v); },
      setNumberFormat: () => {}, setFontWeight: () => {},
    }),
  };
  const ctx: Record<string, unknown> = {
    console: { log: (s: string) => logs.push(s) },
    SpreadsheetApp: {
      flush: () => {},
      getActiveSpreadsheet: () => ({ setSpreadsheetTimeZone: () => {}, getSheetByName: () => (exists ? sheet : null), insertSheet: () => { exists = true; return sheet; } }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props.get(k) ?? null, setProperty: (k: string, v: string) => props.set(k, v) }) },
    Utilities: { getUuid: () => crypto.randomUUID() },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s: string) => ({ setMimeType: () => s }) },
  };
  runInNewContext(readFileSync('integrations/google-sheet.gs', 'utf8'), ctx);
  const gs = ctx as { caiDat(): void; doPost(e: unknown): string };
  return { cells, logs, caiDat: () => gs.caiDat(), post: (contents: string) => gs.doPost({ postData: { contents } }) };
}

const claim = (id: string, over: Partial<ClaimRecord> = {}): ClaimRecord => ({
  id, deviceId: 'device-' + id, day: '2026-12-20', phone: '0912345678', name: 'Nguyễn An', type: 'gift',
  gifts: [{ giftId: GIFTS[0].id, variantId: null }], idempotencyKey: 'key-' + id, createdAt: Date.parse('2026-12-20T03:00:00Z'),
  voucherCode: null, voucherStatus: null, sendAttempts: 0, ...over,
});

let repo: SqliteRepo, google: Server, url: string, gs: ReturnType<typeof fakeAppsScript>, secret: string;
/** 'ok' · 'html': trang đăng nhập · 'lost': Google đã ghi nhưng phản hồi bị mất */
let mode: 'ok' | 'html' | 'lost';

beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  repo = new SqliteRepo(':memory:');
  gs = fakeAppsScript();
  gs.caiDat();
  secret = gs.logs[0].split('=')[1];
  mode = 'ok';
  let reply = '';
  google = createServer((req, res) => {
    if (req.method === 'GET') { res.end(reply); return; } // đích của 302, như script.googleusercontent.com
    let body = '';
    req.on('data', (d) => { body += d; }).on('end', () => {
      if (mode === 'html') { res.setHeader('Content-Type', 'text/html'); res.end('<html>Đăng nhập</html>'); return; }
      reply = gs.post(body);
      if (mode === 'lost') { res.destroy(); return; }
      res.writeHead(302, { Location: '/echo' }).end();
    });
  });
  await new Promise<void>((r) => google.listen(0, r));
  url = `http://127.0.0.1:${(google.address() as AddressInfo).port}/exec`;
});
afterEach(async () => { vi.restoreAllMocks(); await new Promise((r) => google.close(r)); repo.close(); });

const sync = (key = secret) => new SheetSync(repo, appsScriptWriter(url, key), GIFTS);

describe('Google Sheet', () => {
  it('ghi họ tên, SĐT giữ số 0 đầu, tên mẫu quà; chạy lại không thêm dòng', async () => {
    repo.putClaim(claim('a'));
    const s = sync();
    await s.flush();
    await s.flush();
    expect(gs.cells).toHaveLength(2); // tiêu đề + 1 khách
    expect(gs.cells[1].slice(1)).toEqual(['Nguyễn An', '0912345678', 'Nhận quà', GIFTS[0].name, '', 'a']);
    expect((gs.cells[1][0] as Date).getTime()).toBe(claim('a').createdAt);
  });

  it('tên chứa công thức được ghi dạng chữ', async () => {
    repo.putClaim(claim('a', { name: '=IMPORTXML("https://evil.example")' }));
    await sync().flush();
    expect(gs.cells[1][1]).toBe('=IMPORTXML("https://evil.example")');
  });

  it('voucher: trạng thái đổi thì cập nhật đúng dòng cũ, không ghi mã', async () => {
    repo.putClaim(claim('v', { type: 'voucher', gifts: [], voucherCode: 'BI-MAT-50K', voucherStatus: 'pending' }));
    const s = sync();
    await s.flush();
    expect(gs.cells[1][5]).toBe('Chờ gửi mã');
    repo.setVoucherStatus('v', 'sent', 1);
    await s.flush();
    expect(gs.cells).toHaveLength(2);
    expect(gs.cells[1][5]).toBe('Đã gửi mã');
    expect(JSON.stringify(gs.cells)).not.toContain('BI-MAT-50K');
  });

  it('Google lỗi thì giữ lại và gửi sau; phản hồi bị mất không tạo dòng trùng', async () => {
    repo.putClaim(claim('a'));
    const s = sync();
    mode = 'html';
    await s.flush();
    expect(repo.unsyncedClaims(10)).toHaveLength(1);
    mode = 'lost';
    await s.flush();
    expect(gs.cells).toHaveLength(2);
    expect(repo.unsyncedClaims(10)).toHaveLength(1);
    mode = 'ok';
    await s.flush();
    expect(gs.cells).toHaveLength(2);
    expect(repo.unsyncedClaims(10)).toHaveLength(0);
  });

  it('sai mã bí mật thì không ghi gì', async () => {
    const row: SheetRow = { id: 'x', createdAt: 0, name: 'x', phone: '0', choice: '', gifts: '', voucherStatus: '' };
    await expect(appsScriptWriter(url, 'sai')([row])).rejects.toThrow('SAI_MA_BI_MAT');
    expect(gs.cells).toHaveLength(1);
  });

  it('nhiều hơn một lô vẫn ghi đủ; chạy lại caiDat không đổi mã', async () => {
    for (let i = 0; i < 120; i++) repo.putClaim(claim(`c${i}`, { phone: `09${String(i).padStart(8, '0')}` }));
    await sync().flush();
    expect(gs.cells).toHaveLength(121);
    gs.caiDat();
    expect(gs.logs[1]).toBe(gs.logs[0]);
    expect(gs.cells).toHaveLength(121);
  });
});
