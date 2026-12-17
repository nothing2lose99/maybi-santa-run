import { GAME_CONFIG } from '../game.config.ts';

/**
 * Luật "không bao giờ bí đường".
 * Trạng thái = (làn 0..2) × (thao tác vừa làm: 0 chạy, 1 nhảy, 2 trượt), gói trong bitmask 9 bit.
 * Đi qua từng hàng, chỉ giữ các trạng thái mà một người chơi bình thường kịp thực hiện.
 */
export type Reach = number;

export const ALL_REACHABLE: Reach = 0b001001001; // đứng ở bất kỳ làn nào, đang chạy thường

const bit = (lane: number, action: number): number => 1 << (lane * 3 + action);

/** Thao tác cần để qua ô: 0 chạy, 1 nhảy, 2 trượt, -1 không qua được (phải đổi làn). */
export function actionForCell(cell: string): number {
  if (cell === '.') return 0;
  const dodge = GAME_CONFIG.obstacles[cell as 'B' | 'N' | 'K' | 'I'].dodge;
  return dodge === 'lane' ? -1 : dodge === 'jump' ? 1 : 2;
}

function settleSec(from: number, to: number): number {
  const s = GAME_CONFIG.safety;
  if (from === 1 && to === 1) return s.jumpToJumpSec;
  if (from === 1 && to === 2) return s.jumpToSlideSec;
  if (from === 2 && to === 1) return s.slideToJumpSec;
  if (from === 2 && to === 2) return s.slideToSlideSec;
  return 0;
}

/** Các trạng thái còn sống sau khi đi qua hàng `cells`, cách hàng trước `gapSec` giây. 0 = bí đường. */
export function advance(reach: Reach, cells: string, gapSec: number): Reach {
  const step = GAME_CONFIG.safety.laneStepSec;
  let next = 0;
  for (let lane = 0; lane < 3; lane++) {
    const action = actionForCell(cells[lane]);
    if (action < 0) continue;
    for (let l0 = 0; l0 < 3; l0++) {
      for (let a0 = 0; a0 < 3; a0++) {
        if (!(reach & bit(l0, a0))) continue;
        const need = Math.max(Math.abs(lane - l0) * step, settleSec(a0, action));
        if (need <= gapSec) next |= bit(lane, action);
      }
    }
  }
  return next;
}

/** Kiểm tra một chuỗi hàng hoàn chỉnh (dùng trong test). */
export function hasSafePath(rows: readonly { cells: string; gapSec: number }[], start: Reach = ALL_REACHABLE): boolean {
  let reach = start;
  for (const r of rows) {
    reach = advance(reach, r.cells, r.gapSec);
    if (reach === 0) return false;
  }
  return true;
}
