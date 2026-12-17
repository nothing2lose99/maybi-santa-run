import type { InputLog } from './sim/run-sim.ts';

export interface GiftView { id: string; name: string; image: string | null; productUrl: string | null }
export interface BoxView { index: number; gift: GiftView | null }
export type ClaimType = 'gift' | 'voucher';
/** shown: mã hiện thẳng trên màn hình cho khách · pending: đang chờ kênh gửi · sent: kênh gửi đã báo thành công · failed: gửi lỗi, mã vẫn được giữ để gửi lại */
export type VoucherStatus = 'shown' | 'pending' | 'sent' | 'failed';

export interface ClaimView {
  type: ClaimType;
  gifts: GiftView[];
  voucherStatus: VoucherStatus | null;
  /** Chỉ có khi mã hiện trên màn hình VÀ người xem đang dùng đúng thiết bị đã chốt. */
  voucherCode: string | null;
  phoneMasked: string;
}

export interface DayState {
  /** Ngày theo giờ Việt Nam mà trạng thái này thuộc về. */
  day: string;
  turnsLeft: number;
  turnsPerDay: number;
  bestCandies: number;
  /** Số hộp theo mốc cao nhất trong ngày; `gift` null = chưa khui. */
  boxes: BoxView[];
  claim: ClaimView | null;
}

export interface StartRunResult { runId: string; seed: number; state: DayState }
export interface FinishRunInput { runId: string; candies: number; durationMs: number; inputs: InputLog }
/** `candies` là con số server tự tính lại, không phải số client gửi lên. */
export interface FinishRunResult { candies: number; newBoxes: number; state: DayState }
export interface OpenBoxResult { index: number; gift: GiftView; state: DayState }

export interface ClaimInput {
  day: string;
  type: ClaimType;
  name: string;
  phone: string;
  idempotencyKey: string;
  /** Mẫu thay thế cho hộp hết hàng: { chỉ số hộp: giftId } */
  replacements?: Record<number, string>;
}
export interface ClaimResult {
  claim: ClaimView;
  /** true khi SĐT (hoặc thiết bị) đã chốt trước đó: đây là kết quả cũ, không cấp thêm. */
  alreadyClaimed: boolean;
  state: DayState;
}

export interface OutOfStockDetails { missing: number[]; alternatives: GiftView[] }

export type ErrorCode =
  | 'NO_TURNS' | 'GAME_UPDATED' | 'INVALID_RUN' | 'BOX_LOCKED' | 'BOXES_NOT_OPENED' | 'NO_REWARD' | 'DAY_CLOSED'
  | 'INVALID_NAME' | 'INVALID_PHONE' | 'OUT_OF_STOCK' | 'VOUCHER_UNAVAILABLE' | 'RATE_LIMITED' | 'BAD_REQUEST' | 'NETWORK' | 'SERVER';

export class GameError extends Error {
  readonly code: ErrorCode;
  readonly details: unknown;
  constructor(code: ErrorCode, details?: unknown) {
    super(code);
    this.name = 'GameError';
    this.code = code;
    this.details = details;
  }
}
