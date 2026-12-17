import { GAME_CONFIG } from '../game.config.ts';
import { createRng } from '../rng.ts';
import { jumpArc, phaseFor, Spawner, type Badge, type Candy, type Obstacle, type SpawnSink } from './spawner.ts';

/** Mã thao tác: 0 trái · 1 phải · 2 nhảy · 3 trượt */
export type ActionCode = 0 | 1 | 2 | 3;
export const LEFT: ActionCode = 0, RIGHT: ActionCode = 1, JUMP: ActionCode = 2, SLIDE: ActionCode = 3;

/** Log thao tác: [tick, mã, tick, mã, ...] */
export type InputLog = number[];

export interface SimListener extends SpawnSink {
  candyTaken(c: Candy): void;
  badgeTaken(b: Badge): void;
  hit(o: Obstacle): void;
  milestone(candies: number): void;
  jump(): void;
  land(): void;
  slide(): void;
  lane(dir: -1 | 1): void;
}

const C = GAME_CONFIG;
const DT = 1 / C.run.tickRate;
const ticks = (sec: number): number => Math.round(sec * C.run.tickRate);
export const RUN_TICKS = ticks(C.run.durationSec);
const JUMP_TICKS = ticks(C.player.jumpSec);
const SLIDE_TICKS = ticks(C.player.slideSec);
const BUFFER_TICKS = ticks(C.player.inputBufferSec);
const SLOW_TICKS = ticks(C.collision.slowSec);
const INVULN_TICKS = ticks(C.collision.invulnerableSec);

/** Các làn trong cùng hàng được xếp lần lượt nên kẹo không sắp đúng theo quãng đường: phải nhìn xa hơn một hàng kẹo dài nhất. */
const CANDY_SCAN_M = Math.max(...(['easy', 'hard', 'expert'] as const).map((p) => (C.spawner.candiesPerLine[p] - 1) * C.spawner.candySpacingSec * C.speed[p])) + 2;

export const laneX = (lane: number): number => (lane - 1) * C.lanes.width;

/**
 * Toàn bộ luật của một lượt chạy, không phụ thuộc DOM/Three.js.
 * Cùng seed + cùng log thao tác → cùng kết quả ở trình duyệt, bot playtest và server.
 * Vì vậy KHÔNG dùng Math.random, Date, sin/cos trong file này.
 */
export class RunSim {
  tick = 0;
  ended = false;
  dist = 0;
  speed = C.speed.start;
  lane = 1;
  x = 0;
  y = 0;
  candies = 0;
  badgesTaken = 0;
  hits = 0;
  /** Lượt kết thúc vì hết mạng, không phải vì hết giờ. */
  dead = false;
  /** > 0 khi đang nhảy (tick đã trôi qua + 1). */
  jumpTick = 0;
  fastFall = false;
  /** Số tick trượt còn lại. */
  slideLeft = 0;
  slowLeft = 0;
  invulnLeft = 0;
  readonly log: InputLog = [];
  readonly spawner: Spawner;

  private slowMul = 1;
  private listener: SimListener | null;
  private buffered: ActionCode | -1 = -1;
  private bufferLeft = 0;
  private oHead = 0;
  private cHead = 0;
  private bHead = 0;
  private milestoneIdx = 0;
  private lives: number;

  /** @param lives chỉ truyền khác mặc định khi cần đo riêng lượng kẹo mà không tính luật mạng */
  constructor(seed: number, listener: SimListener | null = null, lives = C.collision.lives) {
    this.listener = listener;
    this.lives = lives;
    this.spawner = new Spawner(createRng(seed), listener);
    this.spawner.fill(C.spawner.aheadM, 0);
  }

  get airborne(): boolean { return this.y > 0 || this.jumpTick > 0; }
  get sliding(): boolean { return this.slideLeft > 0; }
  get secondsLeft(): number { return Math.ceil((RUN_TICKS - this.tick) / C.run.tickRate); }
  get livesLeft(): number { return Math.max(0, this.lives - this.hits); }
  /** Số kẹo được tính cho lượt này. */
  get score(): number { return this.dead && !C.collision.keepCandiesOnDeath ? 0 : this.candies; }
  get currentSpeed(): number { return this.speed * this.slowMul; }

  /** Nhận thao tác ngay lập tức (giữa hai tick). */
  input(action: ActionCode): void {
    if (this.ended) return;
    this.log.push(this.tick, action);
    if (action === LEFT || action === RIGHT) {
      const next = this.lane + (action === LEFT ? -1 : 1);
      if (next < 0 || next > 2) return;
      this.lane = next;
      this.listener?.lane(action === LEFT ? -1 : 1);
    } else if (action === JUMP) {
      if (this.airborne) this.buffer(JUMP);
      else this.startJump();
    } else if (this.airborne) {
      this.fastFall = true;
      this.buffer(SLIDE);
    } else {
      this.startSlide();
    }
  }

  step(): void {
    if (this.ended) return;
    this.tick++;

    // Tốc độ
    const target = C.speed[phaseFor(this.candies)];
    if (this.speed < target) this.speed = Math.min(target, this.speed + C.speed.accel * DT);
    if (this.slowLeft > 0) this.slowLeft--;
    this.slowMul += ((this.slowLeft > 0 ? C.collision.slowFactor : 1) - this.slowMul) * 0.14;
    if (this.invulnLeft > 0) this.invulnLeft--;
    this.dist += this.speed * this.slowMul * DT;

    // Đổi làn
    const dx = laneX(this.lane) - this.x;
    this.x = Math.abs(dx) < 0.002 ? laneX(this.lane) : this.x + dx * C.player.laneSmoothing;

    this.stepVertical();
    this.spawner.fill(this.dist + C.spawner.aheadM, this.candies);
    this.collect();
    this.collide();

    if (this.tick >= RUN_TICKS) this.ended = true;
  }

  private buffer(a: ActionCode): void {
    this.buffered = a;
    this.bufferLeft = a === SLIDE ? JUMP_TICKS : BUFFER_TICKS;
  }

  private startJump(): void {
    this.slideLeft = 0;
    this.jumpTick = 1;
    this.fastFall = false;
    this.listener?.jump();
  }

  private startSlide(): void {
    this.slideLeft = SLIDE_TICKS;
    this.listener?.slide();
  }

  private stepVertical(): void {
    if (this.slideLeft > 0) this.slideLeft--;
    if (this.jumpTick > 0) {
      if (this.fastFall) {
        this.y -= C.player.fastFallSpeed * DT;
      } else {
        this.y = this.jumpTick >= JUMP_TICKS ? 0 : jumpArc(this.jumpTick / JUMP_TICKS);
        this.jumpTick++;
      }
      if (this.y <= 0) {
        this.y = 0;
        this.jumpTick = 0;
        this.fastFall = false;
        this.listener?.land();
      }
    }
    if (this.bufferLeft > 0) {
      if (!this.airborne) {
        if (this.buffered === JUMP) this.startJump();
        else this.startSlide();
        this.bufferLeft = 0;
      } else this.bufferLeft--;
    }
  }

  private collect(): void {
    const { candies, badges } = this.spawner;
    const cy = this.y + (this.sliding ? C.player.slideCenterY : C.player.centerY);
    while (this.cHead < candies.length && candies[this.cHead].d < this.dist - 1.5) this.cHead++;
    for (let i = this.cHead; i < candies.length; i++) {
      const c = candies[i];
      if (c.d > this.dist + CANDY_SCAN_M) break;
      if (c.taken || Math.abs(c.d - this.dist) > C.candy.pickupZ) continue;
      if (Math.abs(laneX(c.lane) - this.x) > C.candy.pickupX || Math.abs(c.y - cy) > C.candy.pickupY) continue;
      c.taken = true;
      this.listener?.candyTaken(c);
      this.add(C.candy.value);
    }
    while (this.bHead < badges.length && badges[this.bHead].d < this.dist - 1.5) this.bHead++;
    for (let i = this.bHead; i < badges.length; i++) {
      const b = badges[i];
      if (b.d > this.dist + 3) break;
      if (b.taken || Math.abs(b.d - this.dist) > C.badge.pickupZ) continue;
      if (Math.abs(laneX(b.lane) - this.x) > C.badge.pickupX || Math.abs(b.y - cy) > C.badge.pickupY) continue;
      b.taken = true;
      this.badgesTaken++;
      this.listener?.badgeTaken(b);
      this.add(C.badge.value);
    }
  }

  private add(n: number): void {
    this.candies += n;
    // Huy hiệu có thể vượt qua mốc: báo mốc cao nhất vừa đạt.
    let reached = 0;
    while (this.milestoneIdx < C.milestones.length && this.candies >= C.milestones[this.milestoneIdx].candies) {
      reached = C.milestones[this.milestoneIdx++].candies;
    }
    if (reached) this.listener?.milestone(reached);
  }

  private collide(): void {
    const { obstacles } = this.spawner;
    while (this.oHead < obstacles.length && obstacles[this.oHead].d < this.dist - 2) this.oHead++;
    if (this.invulnLeft > 0) return;
    for (let i = this.oHead; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (o.d > this.dist + 2) break;
      const def = C.obstacles[o.type];
      if (Math.abs(o.d - this.dist) > def.halfDepth + C.player.halfDepth) continue;
      if (Math.abs(laneX(o.lane) - this.x) > def.halfWidth + C.player.halfWidth) continue;
      if (def.dodge === 'jump' && this.y >= def.height) continue;
      if (def.dodge === 'slide' && this.sliding && this.y <= 0.3) continue;
      o.hit = true;
      this.hits++;
      this.listener?.hit(o);
      if (this.lives > 0 && this.hits >= this.lives) {
        this.dead = this.ended = true;
        return;
      }
      this.slowLeft = SLOW_TICKS;
      this.invulnLeft = INVULN_TICKS;
      return;
    }
  }
}

/** candies: số kẹo được tính (0 nếu hết mạng và config không cho giữ kẹo). */
export interface ReplayResult { candies: number; ticks: number; maxCandies: number }

/** Chạy lại một lượt từ seed + log. Trả về null nếu log sai định dạng. */
export function replayRun(seed: number, log: unknown): ReplayResult | null {
  if (!Array.isArray(log) || log.length % 2 !== 0 || log.length > 6000) return null;
  let prev = 0;
  for (let i = 0; i < log.length; i += 2) {
    const t = log[i], a = log[i + 1];
    if (!Number.isInteger(t) || t < prev || t > RUN_TICKS) return null;
    if (a !== 0 && a !== 1 && a !== 2 && a !== 3) return null;
    prev = t;
  }
  const sim = new RunSim(seed);
  let i = 0;
  while (!sim.ended) {
    while (i < log.length && log[i] === sim.tick) {
      sim.input(log[i + 1] as ActionCode);
      i += 2;
    }
    sim.step();
  }
  return { candies: sim.score, ticks: sim.tick, maxCandies: sim.spawner.collectible };
}
