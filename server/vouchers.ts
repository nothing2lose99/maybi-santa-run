import { REWARD_CONFIG } from '../shared/reward.config.ts';
import { GameError } from '../shared/types.ts';
import { VOUCHER_CODE } from '../shared/voucher.config.ts';
import type { SqliteRepo } from './sqlite-repo.ts';

/** Cấp đúng 1 mã cho một lần chốt. Được gọi BÊN TRONG transaction chốt thưởng. */
export interface VoucherProvider { issue(claimId: string): string }

/** Gán từ kho mã nhập sẵn (bảng voucher_pool). Nhập mã đã tạo trên Haravan: xem README. */
export class PoolVoucherProvider implements VoucherProvider {
  private repo: SqliteRepo;
  constructor(repo: SqliteRepo) { this.repo = repo; }
  issue(claimId: string): string {
    const row = this.repo.db.prepare('UPDATE voucher_pool SET claim_id = ? WHERE code = (SELECT code FROM voucher_pool WHERE claim_id IS NULL LIMIT 1) RETURNING code').get(claimId);
    if (!row) throw new GameError('VOUCHER_UNAVAILABLE');
    return String(row.code);
  }
}

/** Mọi khách nhận cùng một mã (shared/voucher.config.ts). */
export class FixedVoucherProvider implements VoucherProvider {
  issue(): string { return VOUCHER_CODE; }
}

/** Kênh gửi mã. Chỉ trả ok = true khi nhà cung cấp xác nhận đã gửi thành công. */
export interface VoucherSender { send(msg: { phone: string; name: string; code: string }): Promise<{ ok: boolean; error?: string }> }

/** Không có kênh gửi: mã hiện trên màn hình. Muốn gửi thêm qua SMS / Zalo ZNS / email thì viết VoucherSender riêng. */
export class NotConfiguredSender implements VoucherSender {
  async send() { return { ok: false, error: 'NOT_CONFIGURED' }; }
}

/** VOUCHER_SENDER=fake-ok: giả lập gửi thành công khi thử luồng. */
export class FakeOkSender implements VoucherSender {
  async send() { return { ok: true }; }
}

/** Hàng đợi gửi: lỗi thì giữ nguyên mã và thử lại; quá số lần thì chuyển 'failed' để CSKH xử lý. */
export class VoucherOutbox {
  private repo: SqliteRepo;
  private sender: VoucherSender;
  private busy = false;
  constructor(repo: SqliteRepo, sender: VoucherSender) { this.repo = repo; this.sender = sender; }

  async flush(): Promise<void> {
    if (this.busy || this.sender instanceof NotConfiguredSender) return; // chưa có kênh: cứ để 'pending', không đốt lượt thử
    this.busy = true;
    try {
      for (const c of this.repo.pendingVouchers()) {
        const r = await this.sender.send({ phone: c.phone, name: c.name, code: c.voucherCode! }).catch((e: unknown) => ({ ok: false, error: String(e) }));
        const attempts = c.sendAttempts + 1;
        this.repo.setVoucherStatus(c.id, r.ok ? 'sent' : attempts >= REWARD_CONFIG.voucher.maxSendAttempts ? 'failed' : 'pending', attempts);
        if (!r.ok) console.warn(`[voucher] gửi lỗi lần ${attempts} cho lần chốt ${c.id}: ${r.error}`);
      }
    } finally {
      this.busy = false;
    }
  }
}
