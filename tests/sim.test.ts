import { describe, expect, it } from 'vitest';
import { GAME_CONFIG as C } from '../shared/game.config.ts';
import { createRng } from '../shared/rng.ts';
import { PERFECT_BOT, playWithBot, randomFirstTimer } from '../shared/sim/bot.ts';
import { JUMP, LEFT, replayRun, RIGHT, RunSim, RUN_TICKS, SLIDE } from '../shared/sim/run-sim.ts';
import { boxesForCandies } from '../shared/rules.ts';
import { hasSafePath } from '../shared/sim/safety.ts';

describe('luật luôn có đường né', () => {
  it('nhận ra hàng và chuỗi hàng bí đường', () => {
    expect(hasSafePath([{ cells: 'BNB', gapSec: 5 }])).toBe(false);
    expect(hasSafePath([{ cells: 'BIB', gapSec: 2 }])).toBe(true);
    // Từng hàng riêng lẻ đều qua được, nhưng không kịp băng từ trái sang phải
    expect(hasSafePath([{ cells: '.BB', gapSec: 2 }, { cells: 'BB.', gapSec: 0.4 }])).toBe(false);
    expect(hasSafePath([{ cells: '.BB', gapSec: 2 }, { cells: 'BB.', gapSec: 1 }])).toBe(true);
    // Vừa nhảy xong chưa kịp trượt
    expect(hasSafePath([{ cells: 'BIB', gapSec: 2 }, { cells: 'BKB', gapSec: 0.3 }])).toBe(false);
  });

  it('mọi đường chạy sinh ra đều có lối đi, kể cả khi người chơi lên độ khó rất sớm', () => {
    for (let seed = 0; seed < 400; seed++) {
      const sim = new RunSim(seed * 104729);
      for (let d = 0; d < 1000; d += 20) sim.spawner.fill(d, d < 100 ? 0 : d < 300 ? 25 : 55);
      const rows = sim.spawner.rows.filter((r) => r.cells !== '...').map((r) => ({ cells: r.cells, gapSec: r.gapSec }));
      expect(hasSafePath(rows), `seed ${seed}`).toBe(true);
    }
  });

  it('bot hoàn hảo chạy hết lượt không va chạm, luôn qua mốc 20 và mốc 70 vẫn với tới được', () => {
    let top = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const sim = playWithBot(seed * 7919, PERFECT_BOT);
      expect(sim.hits, `seed ${seed}`).toBe(0);
      expect(sim.candies, `seed ${seed}`).toBeGreaterThanOrEqual(20);
      if (sim.candies >= 70) top++;
    }
    expect(top).toBeGreaterThan(0);
  });

  it('thời gian thực tế giữa hai hàng vật cản không dưới mức phản ứng tối thiểu', () => {
    const rng = createRng(5);
    let min = Infinity;
    for (let i = 0; i < 60; i++) {
      const sim = new RunSim(Math.floor(rng() * 2 ** 32));
      const times: number[] = [];
      let idx = 0;
      while (!sim.ended) {
        // Ép tốc độ cao nhất có thể: gom nhanh để vào phase khó sớm
        if (sim.tick === 400) sim.candies = 25;
        if (sim.tick === 1000) sim.candies = 55;
        sim.invulnLeft = 10;
        sim.step();
        const rows = sim.spawner.rows;
        while (idx < rows.length && rows[idx].d <= sim.dist) { if (rows[idx].cells !== '...') times.push(sim.tick / C.run.tickRate); idx++; }
      }
      for (let k = 1; k < times.length; k++) min = Math.min(min, times[k] - times[k - 1]);
    }
    expect(min).toBeGreaterThanOrEqual(C.safety.minReactionSec);
  });
});

describe('kẹo và độ khó', () => {
  it('người chơi giả lập, tốt nhất trong ngày: khoảng 95% được 1 quà · 4% được 2 quà · 1% được 3 quà', () => {
    const rng = createRng(99);
    const N = 2000;
    const share = [0, 0, 0, 0];
    for (let i = 0; i < N; i++) {
      const who = randomFirstTimer(rng);
      let best = 0;
      for (let t = 0; t < C.run.turnsPerDay; t++) best = Math.max(best, playWithBot(Math.floor(rng() * 2 ** 32), who).score);
      share[boxesForCandies(best)] += 100 / N;
    }
    expect(share[0]).toBeLessThan(1);
    expect(share[1]).toBeGreaterThan(92);
    expect(share[1]).toBeLessThan(97);
    expect(share[2]).toBeGreaterThan(2.5);
    expect(share[2]).toBeLessThan(6);
    expect(share[3]).toBeGreaterThan(0.1);
    expect(share[3]).toBeLessThan(2);
  });

  it('nhặt đủ mọi viên trong một hàng kẹo ở cả ba làn, kể cả ở tốc độ cao nhất', () => {
    for (const lane of [0, 1, 2]) {
      const s = new RunSim(1);
      const { candies, obstacles, badges } = s.spawner;
      candies.length = obstacles.length = badges.length = 0;
      s.candies = C.phaseAt.expert;
      s.speed = C.speed.expert;
      s.lane = lane;
      for (let i = 0; i < 60; i++) s.step(); // ổn định làn trước khi tới hàng kẹo
      candies.length = obstacles.length = badges.length = 0;
      const n = C.spawner.candiesPerLine.expert;
      for (let l = 0; l < 3; l++) for (let i = 0; i < n; i++) candies.push({ id: candies.length, lane: l, d: s.dist + 20 + i * C.spawner.candySpacingSec * C.speed.expert, y: C.candy.height, taken: false });
      const line = candies.slice(lane * n, lane * n + n);
      for (let i = 0; i < 90; i++) { obstacles.length = 0; s.step(); }
      expect(line.every((c) => c.taken), `làn ${lane}`).toBe(true);
    }
  });
});

describe('điều khiển và luật lượt chạy', () => {
  const quiet = () => { const s = new RunSim(1); s.invulnLeft = 1e9; return s; };

  it('chỉ ở trong 3 làn, phản hồi ngay tick kế tiếp', () => {
    const s = quiet();
    s.input(LEFT); s.input(LEFT); s.input(LEFT);
    expect(s.lane).toBe(0);
    s.step();
    expect(s.x).toBeLessThan(-0.3);
    s.input(RIGHT); s.input(RIGHT); s.input(RIGHT);
    expect(s.lane).toBe(2);
    for (let i = 0; i < 30; i++) s.step();
    expect(s.x).toBeCloseTo(C.lanes.width, 2);
  });

  it('nhớ lệnh nhảy bấm sớm; vuốt xuống khi đang bay thì rơi nhanh rồi trượt', () => {
    const s = quiet();
    s.input(JUMP);
    while (s.jumpTick < C.player.jumpSec * 60 - 5) s.step();
    s.input(JUMP);
    for (let i = 0; i < 10; i++) s.step();
    expect(s.airborne).toBe(true);
    s.input(SLIDE);
    for (let i = 0; i < 14; i++) s.step();
    expect(s.airborne).toBe(false);
    expect(s.sliding).toBe(true);
  });

  it('còn mạng: va chạm làm chậm lại, giữ nguyên kẹo, bất tử ngắn; hết giờ mới kết thúc', () => {
    const s = new RunSim(3, null, 0);
    let checked = false;
    while (!s.ended) {
      const before = s.candies, hits = s.hits;
      s.step();
      if (s.hits > hits) {
        expect(s.candies).toBeGreaterThanOrEqual(before);
        expect(s.invulnLeft).toBeGreaterThan(0);
        checked = true;
      }
    }
    expect(checked).toBe(true);
    expect(s.tick).toBe(RUN_TICKS);
    expect(s.dead).toBe(false);
  });

  it('3 mạng: mỗi va chạm mất đúng 1 mạng, chạm vật cản thứ 3 thì thua ngay', () => {
    expect(C.collision.lives).toBe(3);
    for (let seed = 1; seed <= 30; seed++) {
      const s = new RunSim(seed);
      const left: number[] = [s.livesLeft];
      while (!s.ended) { s.step(); if (s.livesLeft !== left.at(-1)) left.push(s.livesLeft); }
      expect(left).toEqual([3, 2, 1, 0]); // đứng yên giữa đường thì chắc chắn va đủ 3 lần
      expect(s.dead).toBe(true);
      expect(s.tick).toBeLessThan(RUN_TICKS);
      const tick = s.tick;
      s.input(JUMP); s.step();
      expect(s.tick).toBe(tick);
    }
  });

  it('huy hiệu cộng đúng 10 kẹo: 44 → 54 và báo mốc 50', () => {
    const reached: number[] = [];
    const noop = () => {};
    const s = new RunSim(1, { obstacle: noop, candy: noop, badge: noop, candyTaken: noop, badgeTaken: noop, hit: noop, jump: noop, land: noop, slide: noop, lane: noop, milestone: (m) => reached.push(m) });
    s.spawner.candies.length = 0;
    s.candies = 44;
    s.spawner.badges.push({ id: 0, lane: 1, d: s.dist + 0.5, y: 1, high: false, taken: false });
    s.step();
    expect(s.candies).toBe(54);
    expect(reached).toEqual([50]);
  });
});

describe('chấm lại lượt ở server', () => {
  it('cùng seed + log cho cùng số kẹo', () => {
    const rng = createRng(11);
    for (let i = 0; i < 40; i++) {
      const seed = Math.floor(rng() * 2 ** 32);
      const sim = playWithBot(seed, randomFirstTimer(rng));
      expect(replayRun(seed, sim.log)).toMatchObject({ candies: sim.score, ticks: sim.tick });
    }
  });
  it('lượt hết mạng không được tính kẹo', () => {
    const sim = new RunSim(1);
    while (!sim.ended) sim.step();
    expect(sim.candies).toBeGreaterThan(0);
    expect(replayRun(1, [])?.candies).toBe(C.collision.keepCandiesOnDeath ? sim.candies : 0);
  });
  it('từ chối log sai định dạng', () => {
    for (const bad of [null, 'x', [1], [5, 0, 3, 0], [1, 9], [-1, 0], [1.5, 0], [RUN_TICKS + 1, 0]]) expect(replayRun(1, bad)).toBeNull();
  });
});
