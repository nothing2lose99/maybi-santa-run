/**
 * Playtest headless: `npm run playtest -- [số lượt]`
 * Báo cáo tỷ lệ đạt 20/50/70 kẹo của người chơi giả lập ở lượt đầu.
 */
import { GAME_CONFIG } from '../shared/game.config.ts';
import { boxesForCandies } from '../shared/rules.ts';
import { createRng } from '../shared/rng.ts';
import { PERFECT_BOT, playWithBot, randomFirstTimer } from '../shared/sim/bot.ts';

const N = Number(process.argv[2] ?? 1000);
const pct = (n: number): string => ((100 * n) / N).toFixed(1).padStart(5) + '%';
const avg = (a: number[]): string => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
const at = (sorted: number[], q: number): number => sorted[Math.floor((sorted.length - 1) * q)];

const rng = createRng(20261224);
const C = GAME_CONFIG.collision;
let survived = 0;
const best3: number[] = [];
const scores: number[] = [], hits: number[] = [], collectible: number[] = [], spawned: number[] = [], badges: number[] = [];
const t0 = performance.now();
for (let i = 0; i < N; i++) {
  const seed = Math.floor(rng() * 2 ** 32);
  const sim = playWithBot(seed, randomFirstTimer(rng));
  scores.push(sim.score);
  hits.push(sim.hits);
  badges.push(sim.badgesTaken);
  if (sim.dead) continue;
  survived++;
  collectible.push(sim.spawner.collectible); // chỉ tính lượt chạy đủ giờ
  spawned.push(sim.spawner.candies.length);
}
// Cả ngày: mỗi người chơi đủ số lượt, lấy kết quả cao nhất (không tính họ chơi khá lên)
for (let i = 0; i < N; i++) {
  const who = randomFirstTimer(rng);
  let best = 0;
  for (let t = 0; t < GAME_CONFIG.run.turnsPerDay; t++) best = Math.max(best, playWithBot(Math.floor(rng() * 2 ** 32), who).score);
  best3.push(best);
}
const ms = performance.now() - t0;
const sorted = [...scores].sort((a, b) => a - b);

console.log(`\nPlaytest giả lập · ${N} lượt đầu · ${GAME_CONFIG.run.durationSec}s/lượt · ${C.lives || 'không giới hạn'} mạng · hết mạng ${C.keepCandiesOnDeath ? 'vẫn giữ kẹo' : 'mất kẹo của lượt'} (${ms.toFixed(0)} ms)\n`);
console.log(`  Chạy hết giờ, không hết mạng:  ${pct(survived)}\n`);
for (const m of GAME_CONFIG.milestones) {
  const n = (a: number[]): string => pct(a.filter((s) => s >= m.candies).length);
  console.log(`  Đạt ${m.candies} kẹo (${m.boxes} hộp):  lượt đầu ${n(scores)} · tốt nhất trong ${GAME_CONFIG.run.turnsPerDay} lượt ${n(best3)}`);
}
const share = [0, 1, 2, 3].map((b) => pct(best3.filter((s) => boxesForCandies(s) === b).length).trim());
console.log(`\n  Số quà mỗi người trong ngày:  0 quà ${share[0]} · 1 quà ${share[1]} · 2 quà ${share[2]} · 3 quà ${share[3]}  (mục tiêu ~89% · 10% · 1%)`);
console.log(`\n  Kẹo/lượt     TB ${avg(scores)} · P5 ${at(sorted, 0.05)} · P50 ${at(sorted, 0.5)} · P95 ${at(sorted, 0.95)} · max ${at(sorted, 1)}`);
console.log(`  Va chạm/lượt TB ${avg(hits)} · Huy hiệu/lượt TB ${avg(badges)}`);
console.log(`  Kẹo sinh ra  TB ${avg(spawned)} viên · có thể gom (gồm huy hiệu) min ${Math.min(...collectible)}, TB ${avg(collectible)}`);

let perfHits = 0;
const perf: number[] = [];
for (let i = 0; i < 200; i++) {
  const s = playWithBot(Math.floor(rng() * 2 ** 32), PERFECT_BOT);
  perfHits += s.hits;
  perf.push(s.score);
}
console.log(`\n  Bot hoàn hảo (200 lượt): TB ${avg(perf)} kẹo, min ${Math.min(...perf)}, tổng va chạm ${perfHits}\n`);
