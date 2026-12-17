/** Các mức mật độ điểm ảnh, từ nét nhất tới nhẹ nhất. */
const RATIOS = [2, 1.6, 1.3, 1, 0.8];
const SLOW_FRAME_MS = 20; // dưới ~50 FPS
const WINDOW = 45;

/**
 * Tự hạ độ phân giải khi máy không giữ nổi nhịp.
 * Chỉ hạ, không nâng lại giữa chừng: đổi kích thước canvas liên tục mới là thứ gây khựng.
 * Nếu hạ rồi mà nhịp không khá hơn (iPhone bật chế độ tiết kiệm pin bị khoá 30 FPS) thì trả lại mức cũ và thôi.
 */
export class QualityGovernor {
  private level: number;
  private sum = 0;
  private count = 0;
  private cooldown = 30;
  private before: { level: number; avg: number } | null = null;
  private locked = false;
  private ratios: number[];
  private apply: (ratio: number, snow: number) => void;

  constructor(dpr: number, apply: (ratio: number, snow: number) => void) {
    this.apply = apply;
    const top = Math.min(dpr, RATIOS[0]);
    this.ratios = [top, ...RATIOS.filter((r) => r < top - 0.05)];
    // Máy ít nhân thường là máy tầm thấp: bắt đầu thấp hơn một bậc để lượt đầu đã mượt.
    this.level = (navigator.hardwareConcurrency ?? 8) <= 4 && this.ratios.length > 2 ? 1 : 0;
    this.commit();
  }

  get ratio(): number { return this.ratios[this.level]; }

  /** Gọi mỗi khung hình với khoảng cách thật giữa hai khung (ms). */
  sample(ms: number): void {
    if (this.locked || ms > 250) return; // bỏ qua lúc tab bị ẩn
    if (this.cooldown > 0) { this.cooldown--; return; }
    this.sum += ms;
    if (++this.count < WINDOW) return;
    const avg = this.sum / this.count;
    this.sum = this.count = 0;

    if (this.before) {
      if (avg > this.before.avg * 0.92) {
        this.level = this.before.level;
        this.locked = true;
        this.commit();
        return;
      }
      this.before = null;
    }
    if (avg > SLOW_FRAME_MS && this.level < this.ratios.length - 1) {
      this.before = { level: this.level, avg };
      // Chậm nhiều thì nhảy hai bậc để thấy khác biệt rõ
      this.level = Math.min(this.ratios.length - 1, this.level + (avg > 30 ? 2 : 1));
      this.cooldown = 15;
      this.commit();
    }
  }

  private commit(): void { this.apply(this.ratios[this.level], [1, 0.8, 0.6, 0.45, 0.35][this.level]); }
}
