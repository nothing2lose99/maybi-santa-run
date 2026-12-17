import type { ClaimRecord } from '../shared/reward-core.ts';
import type { Gift } from '../shared/gifts.ts';
import type { VoucherStatus } from '../shared/types.ts';
import type { SqliteRepo } from './sqlite-repo.ts';

export interface SheetRow { id: string; createdAt: number; name: string; phone: string; choice: string; gifts: string; voucherStatus: string }
/** Trả về khi Google Sheet xác nhận đã ghi; ném lỗi trong mọi trường hợp khác. */
export type SheetWriter = (rows: SheetRow[]) => Promise<void>;

const BATCH = 50;
const STATUS: Record<VoucherStatus, string> = { shown: 'Đã hiện mã', pending: 'Chờ gửi mã', sent: 'Đã gửi mã', failed: 'Gửi lỗi' };

/** Gọi Web App của integrations/google-sheet.gs. */
export function appsScriptWriter(url: string, secret: string, timeoutMs = 30_000): SheetWriter {
  return async (rows) => {
    // Apps Script trả 302 sang script.googleusercontent.com; fetch tự đi theo.
    const res = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, rows }), signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let reply: { ok?: boolean; error?: string; count?: number };
    try {
      reply = JSON.parse(text);
    } catch {
      // Google trả trang HTML khi chưa mở quyền "Bất kỳ ai" hoặc link sai.
      throw new Error(`Google không trả JSON (HTTP ${res.status}). Kiểm tra link /exec và quyền truy cập "Bất kỳ ai"`);
    }
    if (reply.ok !== true || reply.count !== rows.length) throw new Error(reply.error ?? 'Apps Script không xác nhận đã ghi');
  };
}

export function toSheetRow(c: ClaimRecord, gifts: Gift[]): SheetRow {
  const label = (giftId: string, variantId: string | null): string => {
    const g = gifts.find((x) => x.id === giftId);
    const variant = g?.variants?.find((v) => v.id === variantId)?.label;
    return (g?.name ?? giftId) + (variant ? ` (${variant})` : '');
  };
  return {
    id: c.id, createdAt: c.createdAt, name: c.name, phone: c.phone,
    choice: c.type === 'gift' ? 'Nhận quà' : 'Voucher 50K',
    gifts: c.gifts.map((g) => label(g.giftId, g.variantId)).join('; '),
    voucherStatus: c.voucherStatus ? STATUS[c.voucherStatus] : '',
  };
}

/**
 * Chép các lần chốt từ SQLite sang Google Sheet. SQLite vẫn là nguồn chính: Google lỗi thì khách
 * không bị ảnh hưởng, dòng chưa ghi được giữ lại và gửi ở lần flush sau.
 */
export class SheetSync {
  private repo: SqliteRepo;
  private write: SheetWriter;
  private gifts: Gift[];
  private busy = false;
  private lastError = '';
  constructor(repo: SqliteRepo, write: SheetWriter, gifts: Gift[]) { this.repo = repo; this.write = write; this.gifts = gifts; }

  async flush(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      for (let claims = this.repo.unsyncedClaims(BATCH); claims.length; claims = this.repo.unsyncedClaims(BATCH)) {
        await this.write(claims.map((c) => toSheetRow(c, this.gifts)));
        this.repo.markSynced(claims);
      }
      if (this.lastError) console.log('[sheet] đã ghi lại được vào Google Sheet');
      this.lastError = '';
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg !== this.lastError) console.warn(`[sheet] chưa ghi được, sẽ tự thử lại: ${msg}`);
      this.lastError = msg;
    } finally {
      this.busy = false;
    }
  }
}
