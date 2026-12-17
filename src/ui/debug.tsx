import { useState } from 'preact/hooks';
import type { GameApi } from '../api/index.ts';
import type { DebugStats } from '../game/engine.ts';

/** Bảng ?debug=1: chỉ dành cho người làm game nên chữ không nằm trong i18n. */
export function DebugPanel(p: { stats: DebugStats | null; api: GameApi; running: boolean; onAutoplay(on: boolean): void; onReset(): void; onSimulate(n: number): void }) {
  const [auto, setAuto] = useState(false);
  const [soldOut, setSoldOut] = useState(false);
  const [open, setOpen] = useState(true);
  const s = p.stats;
  const dbg = p.api?.debug;
  return (
    <div class="sr-debug">
      <button type="button" onClick={() => setOpen(!open)}>{open ? '▾' : '▸'} {s ? `${s.fps} FPS · chậm nhất ${s.worstMs} ms` : 'debug'}</button>
      {open && s && <pre data-stats={JSON.stringify(s)}>{`draw ${s.calls} · tam giác ${(s.triangles / 1000).toFixed(0)}k · dpr ${s.ratio}
kẹo đã sinh ${s.spawned} · có thể gom ${s.collectible}
tốc độ ${s.speed.toFixed(1)} m/s · va chạm ${s.hits}`}</pre>}
      {open && !p.running && (
        <div>
          <label><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.currentTarget.checked); p.onAutoplay(e.currentTarget.checked); }} /> tự chạy</label>
          {dbg && <>
            <label><input type="checkbox" checked={soldOut} onChange={(e) => { setSoldOut(e.currentTarget.checked); dbg.soldOut(e.currentTarget.checked); }} /> quà đã khui hết hàng</label>
            <p>Giả lập lượt: {[13, 35, 54, 72].map((n) => <button key={n} type="button" data-sim={n} onClick={() => p.onSimulate(n)}>{n}</button>)}</p>
            <button type="button" data-reset onClick={p.onReset}>Reset lượt/ngày</button>
          </>}
        </div>
      )}
    </div>
  );
}
