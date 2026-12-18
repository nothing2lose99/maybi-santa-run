import { GAME_CONFIG, type Cell, type Pattern, type PatternRow, type PhaseId } from '../game.config.ts';
import { pickWeighted, type Rng } from '../rng.ts';
import { ALL_REACHABLE, advance, type Reach } from './safety.ts';

export interface Obstacle { id: number; type: Exclude<Cell, '.'>; lane: number; d: number; hit: boolean }
export interface Candy { id: number; lane: number; d: number; y: number; taken: boolean }
export interface Badge { id: number; lane: number; d: number; y: number; high: boolean; taken: boolean }
/** Thông tin hàng, dùng cho bot và debug. */
export interface Row { d: number; cells: string; candies: [number, number, number]; badgeLane: number; badgeHigh: boolean; gapSec: number }

export interface SpawnSink {
  obstacle(o: Obstacle): void;
  candy(c: Candy): void;
  badge(b: Badge): void;
}

const C = GAME_CONFIG;
const patternById = new Map(C.patterns.map((p) => [p.id, p]));
const poolByPhase: Record<PhaseId, Pattern[]> = { easy: [], hard: [], expert: [] };
for (const p of C.patterns) for (const ph of p.phases) poolByPhase[ph].push(p);

export function phaseFor(candies: number): PhaseId {
  return candies >= C.phaseAt.expert ? 'expert' : candies >= C.phaseAt.hard ? 'hard' : 'easy';
}

/** Độ cao nhảy tại thời điểm u∈[0,1] của cú nhảy (parabol, không dùng hàm lượng giác để luôn tất định). */
export const jumpArc = (u: number): number => 4 * C.player.jumpHeight * u * (1 - u);

const mirror = (s: string): string => s[2] + s[1] + s[0];

/**
 * Ghép đường chạy từ các cụm có trọng số. Mỗi cụm chỉ được đặt khi vẫn còn đường né
 * tính từ TẤT CẢ các hàng đã đặt trước đó (bitmask `reach` được mang theo suốt lượt).
 */
export class Spawner {
  readonly obstacles: Obstacle[] = [];
  readonly candies: Candy[] = [];
  readonly badges: Badge[] = [];
  readonly rows: Row[] = [];
  /** Tổng kẹo một người chơi hoàn hảo có thể gom (mỗi hàng chỉ lấy được một làn), gồm cả huy hiệu. */
  collectible = 0;

  private rng: Rng;
  private sink: SpawnSink | null;
  private nextD: number;
  private reach: Reach = ALL_REACHABLE;
  private chunkIndex = 0;
  private lastPattern = '';
  private lastBadgeD = -Infinity;
  /** Giây trống cộng dồn kể từ hàng có vật cản gần nhất. */
  private pendingGap = 0;
  private lineCredit = 0;
  /** Làn có kẹo gần nhất: đoạn khó sẽ ưu tiên đặt kẹo sang phía đối diện để buộc đổi làn. */
  private lastCandyLane = 1;

  constructor(rng: Rng, sink: SpawnSink | null) {
    this.rng = rng;
    this.sink = sink;
    this.nextD = C.speed.easy * C.spawner.leadInSec;
  }

  fill(untilD: number, candiesSoFar: number): void {
    while (this.nextD < untilD) this.placeChunk(phaseFor(candiesSoFar));
  }

  private placeChunk(phase: PhaseId): void {
    const S = C.spawner;
    let chosen: PatternRow[] | null = null;
    let reach = this.reach;

    const tryPattern = (p: Pattern, flip: boolean): boolean => {
      const rows = flip ? p.rows.map((r) => ({ ...r, o: mirror(r.o), c: r.c && mirror(r.c), badge: r.badge && mirror(r.badge) })) : p.rows;
      let r = this.reach;
      let gap = this.pendingGap;
      for (const row of rows) {
        gap += S.rowGapSec[phase] * (row.gap ?? 1);
        if (row.o === '...') continue;
        if (gap < C.safety.minReactionSec) return false;
        r = advance(r, row.o, gap);
        if (r === 0) return false;
        gap = 0;
      }
      chosen = rows;
      reach = r;
      return true;
    };

    if (this.chunkIndex < S.intro.length) {
      tryPattern(patternById.get(S.intro[this.chunkIndex])!, this.rng() < 0.5);
    } else {
      for (let i = 0; i < S.maxRetries && !chosen; i++) {
        const p = pickWeighted(this.rng, poolByPhase[phase], (x) => (x.id === this.lastPattern ? 0 : x.weight));
        if (tryPattern(p, this.chooseFlip(p, phase))) this.lastPattern = p.id;
      }
    }
    if (!chosen) tryPattern(patternById.get(S.fallback)!, false);

    this.reach = reach;
    this.chunkIndex++;
    for (const row of chosen!) this.emitRow(row, phase);
    const rest = S.chunkGapSec[phase];
    this.nextD += rest * C.speed[phase];
    this.pendingGap += rest;
  }

  private chooseFlip(p: Pattern, phase: PhaseId): boolean {
    const random = this.rng() < 0.5;
    const lane = p.rows[0].c ? p.rows[0].c.search(/[oa]/) : -1;
    if (phase === 'easy' || this.lastCandyLane === 1 || lane < 0 || lane === 1) return random;
    return lane === this.lastCandyLane;
  }

  private emitRow(row: PatternRow, phase: PhaseId): void {
    const S = C.spawner;
    const v = C.speed[phase];
    const gapSec = S.rowGapSec[phase] * (row.gap ?? 1);
    this.nextD += gapSec * v;
    this.pendingGap += gapSec;
    const d = this.nextD;
    const info: Row = { d, cells: row.o, candies: [0, 0, 0], badgeLane: -1, badgeHigh: false, gapSec: this.pendingGap };

    if (row.badge && this.rollBadge(d, v)) {
      for (let lane = 0; lane < 3; lane++) {
        if (row.badge[lane] === '.') continue;
        const high = row.badge[lane] === 'h';
        const b: Badge = { id: this.badges.length, lane, d, y: high ? C.badge.highY : C.candy.height + 0.2, high, taken: false };
        this.badges.push(b);
        this.sink?.badge(b);
        info.badgeLane = lane;
        info.badgeHigh = high;
        this.lastBadgeD = d;
        break;
      }
    }

    this.lineCredit += S.lineRate[phase];
    const hasLine = this.lineCredit >= 1;
    if (hasLine) this.lineCredit -= 1;
    const candyLane = hasLine ? this.pickCandyLane(row.c, info.badgeLane) : -1;

    for (let lane = 0; lane < 3; lane++) {
      const cell = row.o[lane] as Cell;
      if (cell !== '.') {
        const o: Obstacle = { id: this.obstacles.length, type: cell, lane, d, hit: false };
        this.obstacles.push(o);
        this.sink?.obstacle(o);
      }
      const kind = row.c?.[lane] ?? '.';
      if (lane !== candyLane) continue;
      const n = S.candiesPerLine[phase];
      for (let i = 0; i < n; i++) {
        const t = (i - (n - 1) / 2) * S.candySpacingSec;
        const y = C.candy.height + (kind === 'a' ? jumpArc(0.5 + t / C.player.jumpSec) : 0);
        const c: Candy = { id: this.candies.length, lane, d: d + t * v, y: cell === 'K' ? C.player.slideCenterY : y, taken: false };
        this.candies.push(c);
        this.sink?.candy(c);
      }
      info.candies[lane] = n;
      this.lastCandyLane = lane;
    }

    this.collectible += Math.max(...info.candies.map((n, l) => n * C.candy.value + (l === info.badgeLane ? C.badge.value : 0)));
    this.rows.push(info);
    if (row.o !== '...') this.pendingGap = 0;
  }

  /**
   * Mỗi hàng chỉ có kẹo ở MỘT làn: kẹo nằm ngang hàng nhau thì người chơi chỉ lấy được một làn, phần còn lại là kẹo "ảo".
   * Chuỗi `c` của cụm là các làn được phép. Ưu tiên làn KỀ BÊN hàng kẹo trước để kẹo chạy xen kẽ
   * mà chỉ cần một lần vuốt; băng qua hai làn ngay lúc vật cản tới thì người chơi giỏi cũng không kịp.
   */
  private pickCandyLane(c: string | undefined, badgeLane: number): number {
    const lanes = [0, 1, 2].filter((l) => (c?.[l] ?? '.') !== '.' && l !== badgeLane);
    if (lanes.length <= 1) return lanes[0] ?? -1;
    const rank = (l: number): number => [1, 0, 2][Math.abs(l - this.lastCandyLane)];
    const best = Math.min(...lanes.map(rank));
    const pool = lanes.filter((l) => rank(l) === best);
    return pool[Math.floor(this.rng() * pool.length)];
  }

  private rollBadge(d: number, v: number): boolean {
    const B = C.badge;
    if (this.badges.length >= B.maxPerRun) return false;
    if (d < B.firstAfterSec * C.speed.easy) return false;
    if (d - this.lastBadgeD < B.minGapSec * v) return false;
    return this.rng() < B.chance;
  }
}
