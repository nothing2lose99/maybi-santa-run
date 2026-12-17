import { GAME_CONFIG } from '../game.config.ts';
import { createRng, type Rng } from '../rng.ts';
import { JUMP, LEFT, RIGHT, RunSim, SLIDE, type ActionCode } from './run-sim.ts';
import { actionForCell } from './safety.ts';

/**
 * Người chơi giả lập dùng cho playtest. ĐÂY LÀ MÔ HÌNH GIẢ ĐỊNH, không phải dữ liệu người thật:
 * dùng để so sánh các bộ config với nhau, còn con số cuối cùng phải đo lại trên mobile.
 */
export interface BotProfile {
  /** Trễ từ lúc nhìn thấy hàng tới lúc bắt đầu vuốt (giây). */
  reactionSec: number;
  reactionJitterSec: number;
  /** Xác suất chọn nhầm làn / quên thao tác ở mỗi hàng. */
  mistake: number;
  /** Xác suất chỉ lo né, không để ý kẹo ở mỗi hàng. */
  ignoreCandy: number;
  /** Sai số canh thời điểm nhảy/trượt (giây). */
  timingJitterSec: number;
  /** Nhìn trước bao xa (giây). */
  lookaheadSec: number;
  /** Nghỉ giữa hai lần vuốt. */
  swipeGapSec: number;
  /** Thời gian đầu lượt còn đang tìm hiểu cách chơi, chưa vuốt gì. */
  confusedSec: number;
}

export const PERFECT_BOT: BotProfile = {
  reactionSec: 0, reactionJitterSec: 0, mistake: 0, ignoreCandy: 0, timingJitterSec: 0,
  lookaheadSec: 2.4, swipeGapSec: 0.1, confusedSec: 0,
};

/** Rút ngẫu nhiên một người chơi lần đầu: skill 0 = rất lóng ngóng, 1 = quen chơi endless runner. */
export function randomFirstTimer(rng: Rng): BotProfile {
  const skill = rng(); // phân bố đều: cố ý có nhiều người rất yếu để kết quả thiên về thận trọng
  return {
    reactionSec: 0.8 - 0.5 * skill,
    reactionJitterSec: 0.26 - 0.16 * skill,
    mistake: 0.5 - 0.44 * skill,
    ignoreCandy: 0.85 - 0.75 * skill,
    timingJitterSec: 0.2 - 0.15 * skill,
    lookaheadSec: 1.0 + 0.8 * skill,
    swipeGapSec: 0.3 - 0.14 * skill,
    confusedSec: 10 * (1 - skill) * rng(),
  };
}

const gauss = (rng: Rng): number => rng() + rng() + rng() + rng() - 2; // σ ≈ 0.58

interface Planned { tick: number; action: ActionCode }

export function playWithBot(seed: number, profile: BotProfile, botSeed = seed ^ 0x5bd1e995, lives = GAME_CONFIG.collision.lives): RunSim {
  const rng = createRng(botSeed);
  const sim = new RunSim(seed, null, lives);
  const rate = GAME_CONFIG.run.tickRate;
  const plan: Planned[] = [];
  let rowIdx = 0;
  let plannedLane = 1;
  let lastSwipeTick = 0;
  /** Tick mà hàng gần nhất đã quyết định sẽ đi qua: không đổi làn trước thời điểm này. */
  let busyUntil = 0;

  while (!sim.ended) {
    const rows = sim.spawner.rows;
    while (rowIdx < rows.length) {
      const row = rows[rowIdx];
      const eta = (row.d - sim.dist) / Math.max(1, sim.currentSpeed);
      if (eta > profile.lookaheadSec) break;
      rowIdx++;
      if (sim.tick < profile.confusedSec * rate) continue;

      const reaction = Math.max(0, profile.reactionSec + gauss(rng) * profile.reactionJitterSec);
      const greedy = rng() >= profile.ignoreCandy;
      let best = plannedLane;
      let bestScore = -Infinity;
      const next = rows[rowIdx];
      for (let lane = 0; lane < 3; lane++) {
        const act = actionForCell(row.cells[lane]);
        let score = act < 0 ? -100 : 0;
        score -= Math.abs(lane - plannedLane) * 1.2;
        if (act > 0) score -= 0.8;
        if (greedy) {
          score += row.candies[lane];
          if (row.badgeLane === lane) score += 9;
          if (next && actionForCell(next.cells[lane]) >= 0) score += next.candies[lane] * 0.3;
        }
        // Tránh chọn làn khiến hàng kế tiếp không còn lối.
        if (next && next.cells !== '...') {
          let reachable = false;
          for (let l = 0; l < 3; l++) if (actionForCell(next.cells[l]) >= 0 && Math.abs(l - lane) * 0.3 <= next.gapSec) reachable = true;
          if (!reachable) score -= 50;
        }
        if (score > bestScore) { bestScore = score; best = lane; }
      }

      const slip = rng() < profile.mistake;
      if (slip && rng() < 0.5) best = Math.floor(rng() * 3);

      let t = Math.max(sim.tick + reaction * rate, lastSwipeTick + profile.swipeGapSec * rate, busyUntil);
      while (plannedLane !== best) {
        const dir = best < plannedLane ? -1 : 1;
        plan.push({ tick: Math.round(t), action: dir < 0 ? LEFT : RIGHT });
        plannedLane += dir;
        lastSwipeTick = t;
        t += profile.swipeGapSec * rate;
      }

      const arrive = sim.tick + eta * rate;
      const act = actionForCell(row.cells[best]);
      const wantHighBadge = greedy && row.badgeHigh && row.badgeLane === best;
      if ((act === 1 || act === 2 || wantHighBadge) && !(slip && rng() < 0.5)) {
        const lead = act === 2 ? GAME_CONFIG.player.slideSec * 0.5 : GAME_CONFIG.player.jumpSec * 0.5;
        const at = arrive - (lead + gauss(rng) * profile.timingJitterSec) * rate;
        plan.push({ tick: Math.round(Math.max(at, sim.tick + reaction * rate)), action: act === 2 ? SLIDE : JUMP });
      }
      busyUntil = arrive + 0.06 * rate;
    }

    for (let i = 0; i < plan.length; ) {
      if (plan[i].tick <= sim.tick) {
        sim.input(plan[i].action);
        plan.splice(i, 1);
      } else i++;
    }
    sim.step();
  }
  return sim;
}
