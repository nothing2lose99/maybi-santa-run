/**
 * Đổi model placeholder sang file của designer chỉ bằng cách điền đường dẫn ở đây.
 * - url = null → dùng model dựng bằng code.
 * - Đặt file .glb vào thư mục public/models/ rồi ghi url: 'models/santa.glb'.
 * - Chuẩn: 1 đơn vị = 1 mét, gốc toạ độ ở giữa chân, mặt trước model hướng về -Z (chạy ra xa camera).
 *   Nếu model hướng khác thì chỉnh rotationY (radian).
 */
export interface ModelAsset { url: string | null; scale: number; rotationY: number }

export const ASSETS = {
  santa: {
    url: null, scale: 1, rotationY: 0,
    /** Tên animation clip trong file .glb ứng với từng trạng thái. */
    clips: { run: 'Run', jump: 'Jump', slide: 'Slide', hit: 'Hit', cheer: 'Cheer', idle: 'Idle', dead: 'Dead' },
  } as ModelAsset & { clips: Record<'run' | 'jump' | 'slide' | 'hit' | 'cheer' | 'idle' | 'dead', string> },

  obstacles: {
    B: { url: null, scale: 1, rotationY: 0 } as ModelAsset,
    N: { url: null, scale: 1, rotationY: 0 } as ModelAsset,
    K: { url: null, scale: 1, rotationY: 0 } as ModelAsset,
    I: { url: null, scale: 1, rotationY: 0 } as ModelAsset,
  },
  candy: { url: null, scale: 1, rotationY: 0 } as ModelAsset,

  /** TODO(MAYBI): logo và Huy hiệu MAYBI chính thức. Khi null, huy hiệu vẽ chữ MAYBI bằng canvas. */
  badge: { url: null, scale: 1, rotationY: 0 } as ModelAsset,
  badgeText: 'MAYBI',
};
