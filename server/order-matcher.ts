import type { SqliteRepo } from './sqlite-repo.ts';

export interface HaravanOrder { id: string; phone: string; totalVnd: number; createdAt: number; cancelled: boolean }
export interface MatchedGift { claimId: string; boxIndex: number; giftId: string; variantId: string | null }

/** Đối chiếu đơn Haravan với quà đã giữ theo cùng số điện thoại. */
export interface OrderMatcher {
  /** Trả về các món cần bỏ vào đơn và đánh dấu đã gắn. Gọi lại với cùng đơn không cấp thêm. */
  match(order: HaravanOrder): MatchedGift[];
}

/**
 * STUB – chưa được nối vào webhook nào.
 * Khi tích hợp thật: nhận webhook `orders/create` | `orders/paid` của Haravan, xác thực chữ ký HMAC,
 * chuẩn hoá SĐT bằng normalizePhone(), gọi match(), rồi ghi chú/thêm sản phẩm quà vào đơn qua Admin API.
 */
export class SqliteOrderMatcher implements OrderMatcher {
  private repo: SqliteRepo;
  private isEligible: (o: HaravanOrder) => boolean;

  /** @param isEligible TODO(MAYBI): điều kiện đơn (giá trị tối thiểu, thời hạn giữ quà, kênh bán…). Mặc định: từ chối tất cả. */
  constructor(repo: SqliteRepo, isEligible: (o: HaravanOrder) => boolean = () => false) {
    this.repo = repo;
    this.isEligible = isEligible;
  }

  match(order: HaravanOrder): MatchedGift[] {
    if (order.cancelled || !this.isEligible(order)) return [];
    return this.repo.transaction(() => {
      this.repo.db.prepare(`UPDATE reservations SET order_id = ? WHERE order_id IS NULL
        AND claim_id IN (SELECT id FROM claims WHERE phone = ? AND type = 'gift' AND created_at <= ?)`).run(order.id, order.phone, order.createdAt);
      return (this.repo.db.prepare('SELECT * FROM reservations WHERE order_id = ?').all(order.id)).map((r) => ({
        claimId: String(r.claim_id), boxIndex: Number(r.box_index), giftId: String(r.gift_id), variantId: r.variant_id as string | null,
      }));
    });
  }
}
