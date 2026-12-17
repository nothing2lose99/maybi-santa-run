import { GAME_CONFIG } from '../../shared/game.config.ts';
import { JUMP, LEFT, RIGHT, SLIDE, type ActionCode } from '../../shared/sim/run-sim.ts';

const KEYS: Record<string, ActionCode> = {
  ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT,
  ArrowUp: JUMP, KeyW: JUMP, Space: JUMP, ArrowDown: SLIDE, KeyS: SLIDE,
};

/**
 * Nhận vuốt ngay trong pointermove, khi ngón tay vừa qua ngưỡng (không đợi nhấc tay).
 * Sau mỗi lần nhận, gốc được đặt lại tại vị trí hiện tại nên có thể vuốt liên tiếp mà không nhấc ngón.
 */
export function attachInput(el: HTMLElement, onAction: (a: ActionCode) => void): () => void {
  let pointer = -1;
  let ox = 0, oy = 0;
  let last: ActionCode | -1 = -1;
  let lastAt = 0;

  const down = (e: PointerEvent): void => {
    if (pointer !== -1 && e.isPrimary === false) return;
    pointer = e.pointerId;
    ox = e.clientX; oy = e.clientY;
    last = -1;
    // Chuột kéo ra ngoài khung vẫn tính là đang vuốt.
    el.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent): void => {
    if (e.pointerId !== pointer) return;
    const dx = e.clientX - ox, dy = e.clientY - oy;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    const limit = GAME_CONFIG.input.swipeThresholdPx;
    if (ax < limit && ay < limit) return;
    const a: ActionCode = ax > ay ? (dx < 0 ? LEFT : RIGHT) : dy < 0 ? JUMP : SLIDE;
    // Cùng một cú vuốt dài không được tính thành hai lần cùng hướng.
    if (a === last && e.timeStamp - lastAt < 180) { lastAt = e.timeStamp; ox = e.clientX; oy = e.clientY; return; }
    last = a; lastAt = e.timeStamp;
    ox = e.clientX; oy = e.clientY;
    onAction(a);
  };
  const up = (e: PointerEvent): void => { if (e.pointerId === pointer) pointer = -1; };
  const key = (e: KeyboardEvent): void => {
    const a = KEYS[e.code];
    if (a === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    e.preventDefault();
    if (!e.repeat) onAction(a);
  };
  // iOS Safari vẫn cuộn/nảy trang nếu không chặn touchmove, dù đã có touch-action: none.
  const block = (e: TouchEvent): void => { if (e.cancelable) e.preventDefault(); };

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('touchmove', block, { passive: false });
  window.addEventListener('keydown', key);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('touchmove', block);
    window.removeEventListener('keydown', key);
  };
}
