import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type SQLOutputValue } from 'node:sqlite';
import type { ClaimRecord, DayRecord, RewardRepo, RunRecord } from '../shared/reward-core.ts';
import type { VoucherStatus } from '../shared/types.ts';

type Row = Record<string, SQLOutputValue>;

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 3000;
CREATE TABLE IF NOT EXISTS days (
  device_id TEXT NOT NULL, day TEXT NOT NULL, turns_used INTEGER NOT NULL, best_candies INTEGER NOT NULL,
  boxes TEXT NOT NULL, PRIMARY KEY (device_id, day)
) STRICT;
CREATE TABLE IF NOT EXISTS runs (
  run_id TEXT PRIMARY KEY, device_id TEXT NOT NULL, day TEXT NOT NULL, seed INTEGER NOT NULL, started_at INTEGER NOT NULL,
  finished_at INTEGER, candies INTEGER, new_boxes INTEGER NOT NULL, client_candies INTEGER
) STRICT;
CREATE TABLE IF NOT EXISTS claims (
  id TEXT PRIMARY KEY, device_id TEXT NOT NULL, day TEXT NOT NULL, phone TEXT NOT NULL, name TEXT NOT NULL,
  type TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL,
  voucher_code TEXT, voucher_status TEXT, send_attempts INTEGER NOT NULL DEFAULT 0,
  UNIQUE (phone, day), UNIQUE (device_id, day)
) STRICT;
CREATE TABLE IF NOT EXISTS reservations (
  claim_id TEXT NOT NULL REFERENCES claims(id), box_index INTEGER NOT NULL, gift_id TEXT NOT NULL, variant_id TEXT,
  order_id TEXT, PRIMARY KEY (claim_id, box_index)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_reservations_stock ON reservations (gift_id, variant_id);
CREATE TABLE IF NOT EXISTS sheet_sync (claim_id TEXT PRIMARY KEY REFERENCES claims(id), voucher_status TEXT) STRICT;
CREATE TABLE IF NOT EXISTS voucher_pool (code TEXT PRIMARY KEY, claim_id TEXT UNIQUE) STRICT;
`;

export class SqliteRepo implements RewardRepo {
  readonly db: DatabaseSync;
  private depth = 0;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(SCHEMA);
  }

  /** BEGIN IMMEDIATE khoá ghi ngay từ đầu → kiểm tra tồn rồi giữ tồn không bị chen ngang. */
  transaction<T>(fn: () => T): T {
    if (this.depth > 0) return fn();
    this.db.exec('BEGIN IMMEDIATE');
    this.depth++;
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    } finally {
      this.depth--;
    }
  }

  getDay(deviceId: string, day: string): DayRecord | null {
    const r = this.db.prepare('SELECT * FROM days WHERE device_id = ? AND day = ?').get(deviceId, day) as Row | undefined;
    return r ? { deviceId, day, turnsUsed: Number(r.turns_used), bestCandies: Number(r.best_candies), boxes: JSON.parse(String(r.boxes)) } : null;
  }
  putDay(r: DayRecord): void {
    this.db.prepare(`INSERT INTO days VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET
      turns_used = excluded.turns_used, best_candies = excluded.best_candies, boxes = excluded.boxes`)
      .run(r.deviceId, r.day, r.turnsUsed, r.bestCandies, JSON.stringify(r.boxes));
  }

  getRun(runId: string): RunRecord | null {
    const r = this.db.prepare('SELECT * FROM runs WHERE run_id = ?').get(runId) as Row | undefined;
    const num = (v: SQLOutputValue): number | null => (v === null ? null : Number(v));
    return r ? {
      runId, deviceId: String(r.device_id), day: String(r.day), seed: Number(r.seed), startedAt: Number(r.started_at),
      finishedAt: num(r.finished_at), candies: num(r.candies), newBoxes: Number(r.new_boxes), clientCandies: num(r.client_candies),
    } : null;
  }
  putRun(r: RunRecord): void {
    this.db.prepare(`INSERT INTO runs VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT DO UPDATE SET
      finished_at = excluded.finished_at, candies = excluded.candies, new_boxes = excluded.new_boxes, client_candies = excluded.client_candies`)
      .run(r.runId, r.deviceId, r.day, r.seed, r.startedAt, r.finishedAt, r.candies, r.newBoxes, r.clientCandies);
  }

  claimByKey(key: string) { return this.claim('idempotency_key = ?', key); }
  claimByPhone(phone: string, day: string) { return this.claim('phone = ? AND day = ?', phone, day); }
  claimByDevice(deviceId: string, day: string) { return this.claim('device_id = ? AND day = ?', deviceId, day); }

  putClaim(c: ClaimRecord): void {
    this.db.prepare('INSERT INTO claims VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(c.id, c.deviceId, c.day, c.phone, c.name, c.type, c.idempotencyKey, c.createdAt, c.voucherCode, c.voucherStatus, c.sendAttempts);
    const ins = this.db.prepare('INSERT INTO reservations (claim_id, box_index, gift_id, variant_id) VALUES (?,?,?,?)');
    c.gifts.forEach((g, i) => ins.run(c.id, i, g.giftId, g.variantId));
  }

  reservedCount(giftId: string, variantId: string): number {
    return Number((this.db.prepare('SELECT COUNT(*) AS n FROM reservations WHERE gift_id = ? AND variant_id = ?').get(giftId, variantId) as Row).n);
  }

  // ---- Hàng đợi gửi voucher ----
  pendingVouchers(limit = 20): ClaimRecord[] {
    return (this.db.prepare(`SELECT * FROM claims WHERE voucher_status = 'pending' ORDER BY created_at LIMIT ?`).all(limit) as Row[]).map((r) => this.toClaim(r));
  }
  setVoucherStatus(claimId: string, status: VoucherStatus, attempts: number): void {
    this.db.prepare('UPDATE claims SET voucher_status = ?, send_attempts = ? WHERE id = ?').run(status, attempts, claimId);
  }

  // ---- Đồng bộ Google Sheet ----
  /** Lần chốt chưa ghi sang Sheet, hoặc đã ghi nhưng trạng thái voucher vừa đổi. */
  unsyncedClaims(limit: number): ClaimRecord[] {
    return (this.db.prepare(`SELECT c.* FROM claims c LEFT JOIN sheet_sync s ON s.claim_id = c.id
      WHERE s.claim_id IS NULL OR s.voucher_status IS NOT c.voucher_status ORDER BY c.created_at LIMIT ?`).all(limit) as Row[]).map((r) => this.toClaim(r));
  }
  /** Lưu trạng thái đã GỬI đi, không phải trạng thái hiện tại, để thay đổi xảy ra trong lúc gửi không bị sót. */
  markSynced(claims: ClaimRecord[]): void {
    this.transaction(() => {
      const st = this.db.prepare('INSERT INTO sheet_sync VALUES (?, ?) ON CONFLICT DO UPDATE SET voucher_status = excluded.voucher_status');
      for (const c of claims) st.run(c.id, c.voucherStatus);
    });
  }

  close(): void { this.db.close(); }

  private claim(where: string, ...args: string[]): ClaimRecord | null {
    const r = this.db.prepare(`SELECT * FROM claims WHERE ${where}`).get(...args) as Row | undefined;
    return r ? this.toClaim(r) : null;
  }
  private toClaim(r: Row): ClaimRecord {
    const gifts = this.db.prepare('SELECT gift_id, variant_id FROM reservations WHERE claim_id = ? ORDER BY box_index').all(String(r.id)) as Row[];
    return {
      id: String(r.id), deviceId: String(r.device_id), day: String(r.day), phone: String(r.phone), name: String(r.name),
      type: r.type as ClaimRecord['type'], idempotencyKey: String(r.idempotency_key), createdAt: Number(r.created_at),
      voucherCode: r.voucher_code as string | null, voucherStatus: r.voucher_status as VoucherStatus | null, sendAttempts: Number(r.send_attempts),
      gifts: gifts.map((g) => ({ giftId: String(g.gift_id), variantId: g.variant_id as string | null })),
    };
  }
}
