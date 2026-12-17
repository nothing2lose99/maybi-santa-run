/**
 * Cấu hình chương trình thưởng. Những gì MAYBI chưa chốt đều mang chuỗi "TODO(MAYBI)"
 * – không tự điền nội dung kinh doanh. Server sẽ liệt kê các mục này khi khởi động và
 * từ chối chạy ở NODE_ENV=production nếu còn sót (trừ khi đặt ALLOW_TODO_CONFIG=1).
 */
export const REWARD_CONFIG = {
  /** Trong một bộ 1–3 hộp có được ra trùng mẫu không. TODO(MAYBI): chốt cách phân bổ quà. */
  allowDuplicateInSet: false,
  /** Khi mẫu đã khui hết hàng lúc chốt: có cho khách chọn mẫu khác không. TODO(MAYBI) */
  allowSwapWhenOutOfStock: true,
  /** Trọng số mặc định khi gifts.config.json chưa có `weight`. */
  defaultWeight: 1,
  /**
   * Lượt bắt đầu trước 00:00 nhưng kết thúc sau 00:00 vẫn tính cho ngày cũ.
   * Khách có thêm ngần này phút sau nửa đêm để khui và chốt phần thưởng của ngày cũ.
   */
  graceAfterMidnightMin: 30,

  voucher: {
    valueLabel: '50K',
    maxSendAttempts: 5,
  },

  links: {
    /** Link "Danh sách quà tặng" lấy nguyên từ brief (trang 14). TODO(MAYBI): nên thay bằng link collection riêng. */
    giftList:
      'https://maybi.com/search?q=filter=((title%3Aproduct**%C4%91%E1%BA%A7m%20voa)%7C%7C(title%3Aproduct%20adjacent%20%C4%91%E1%BA%A7m%20voa)%7C%7C(titlespace%3Aproduct%20contains%20%C4%91%E1%BA%A7m%20voa)%7C%7C(body%3Aproduct**%C4%91%E1%BA%A7m%20voa)%7C%7C(sku%3Aproduct**%C4%91%E1%BA%A7m%20voa)%7C%7C(barcode%3Aproduct**%C4%91%E1%BA%A7m%20voa)',
  },

  /** Nội dung điều kiện hiển thị cho khách trước khi xác nhận. */
  terms: {
    gift: [
      'Quà được gửi kèm đơn hàng đủ điều kiện trên maybi.com, đặt bằng cùng số điện thoại.',
      'Điều kiện đơn hàng: TODO(MAYBI)',
      'Thời hạn giữ quà: TODO(MAYBI)',
      'Mỗi số điện thoại chốt thưởng tối đa 1 lần/ngày.',
    ],
    voucher: [
      'Bạn nhận 1 mã 50K thay cho toàn bộ quà đã khui.',
      'Điều kiện dùng mã: TODO(MAYBI)',
      'Hạn dùng: TODO(MAYBI)',
      'Mã hiện ngay trên màn hình sau khi xác nhận.',
      'Mỗi số điện thoại chốt thưởng tối đa 1 lần/ngày.',
    ],
  },

  /** Kiểm tra hợp lý khi chốt lượt. */
  antiCheat: {
    /** Đồng hồ máy khách có thể lệch nhẹ so với server. */
    wallClockToleranceMs: 2500,
    /** Lượt bỏ dở quá lâu thì không nhận kết quả nữa. */
    runExpiresMin: 45,
  },
};

export type RewardConfig = typeof REWARD_CONFIG;
export const isTodo = (v: unknown): boolean => typeof v === 'string' && v.includes('TODO(MAYBI)');
