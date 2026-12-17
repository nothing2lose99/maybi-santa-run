import type { ClaimRecord, DayRecord, RewardRepo, RunRecord } from './reward-core.ts';

export interface MemoryData { days: DayRecord[]; runs: RunRecord[]; claims: ClaimRecord[] }

/** Kho JSON trong bộ nhớ: dùng cho unit test và bản demo (lưu xuống localStorage qua `onCommit`). */
export class MemoryRepo implements RewardRepo {
  data: MemoryData;
  private onCommit: (d: MemoryData) => void;

  constructor(data: MemoryData = { days: [], runs: [], claims: [] }, onCommit: (d: MemoryData) => void = () => {}) {
    this.data = data;
    this.onCommit = onCommit;
  }

  transaction<T>(fn: () => T): T {
    const snapshot = structuredClone(this.data);
    try {
      const result = fn();
      this.onCommit(this.data);
      return result;
    } catch (e) {
      this.data = snapshot;
      throw e;
    }
  }

  getDay(deviceId: string, day: string) { return structuredClone(this.data.days.find((d) => d.deviceId === deviceId && d.day === day) ?? null); }
  putDay(r: DayRecord) { this.upsert(this.data.days, r, (d) => d.deviceId === r.deviceId && d.day === r.day); }
  getRun(runId: string) { return structuredClone(this.data.runs.find((r) => r.runId === runId) ?? null); }
  putRun(r: RunRecord) { this.upsert(this.data.runs, r, (x) => x.runId === r.runId); }
  claimByKey(key: string) { return this.data.claims.find((c) => c.idempotencyKey === key) ?? null; }
  claimByPhone(phone: string, day: string) { return this.data.claims.find((c) => c.phone === phone && c.day === day) ?? null; }
  claimByDevice(deviceId: string, day: string) { return this.data.claims.find((c) => c.deviceId === deviceId && c.day === day) ?? null; }
  putClaim(c: ClaimRecord) { this.upsert(this.data.claims, c, (x) => x.id === c.id); }
  reservedCount(giftId: string, variantId: string) {
    let n = 0;
    for (const c of this.data.claims) for (const g of c.gifts) if (g.giftId === giftId && g.variantId === variantId) n++;
    return n;
  }

  private upsert<T>(list: T[], item: T, same: (x: T) => boolean): void {
    const i = list.findIndex(same);
    if (i >= 0) list[i] = structuredClone(item);
    else list.push(structuredClone(item));
  }
}
