import type { ClaimInput, ClaimResult, DayState, FinishRunInput, FinishRunResult, OpenBoxResult, StartRunResult } from '../../shared/types.ts';

/** Giao diện duy nhất mà UI dùng để nói chuyện với "backend". Mọi lỗi đều là GameError. */
export interface GameApi {
  getState(day?: string): Promise<DayState>;
  startRun(): Promise<StartRunResult>;
  finishRun(input: FinishRunInput): Promise<FinishRunResult>;
  openBox(day: string, index: number): Promise<OpenBoxResult>;
  claim(input: ClaimInput): Promise<ClaimResult>;
  /** Chỉ có ở bản demo, dùng cho ?debug=1. */
  debug?: DebugApi;
}

export interface DebugApi {
  resetDay(): void;
  /** Bật để kết quả lượt lấy theo số kẹo chọn trong bảng debug. */
  trustClient(on: boolean): void;
  /** Giả lập các mẫu đã khui hết hàng lúc chốt. */
  soldOut(on: boolean): void;
}
