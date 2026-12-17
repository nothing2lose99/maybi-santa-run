import { GAME_CONFIG } from './game.config.ts';
import type { Gift } from './gifts.ts';
import { toGiftView } from './gifts.ts';
import { REWARD_CONFIG } from './reward.config.ts';
import { pickWeighted, type Rng } from './rng.ts';
import { boxesForCandies, msSinceVnMidnight, normalizeName, normalizePhone, vnDay } from './rules.ts';
import { replayRun } from './sim/run-sim.ts';
import {
  GameError, type ClaimInput, type ClaimResult, type ClaimType, type ClaimView, type DayState, type FinishRunInput,
  type FinishRunResult, type OpenBoxResult, type OutOfStockDetails, type StartRunResult, type VoucherStatus,
} from './types.ts';

export interface DayRecord { deviceId: string; day: string; turnsUsed: number; bestCandies: number; boxes: (string | null)[] }
export interface RunRecord {
  runId: string; deviceId: string; day: string; seed: number; startedAt: number;
  finishedAt: number | null; candies: number | null; newBoxes: number;
  /** Số kẹo client báo, lưu để soi gian lận khi lệch với `candies`. */
  clientCandies: number | null;
}
export interface ReservedGift { giftId: string; variantId: string | null }
export interface ClaimRecord {
  id: string; deviceId: string; day: string; phone: string; name: string; type: ClaimType;
  gifts: ReservedGift[]; idempotencyKey: string; createdAt: number;
  voucherCode: string | null; voucherStatus: VoucherStatus | null; sendAttempts: number;
}

/** Kho dữ liệu đồng bộ: SQLite ở server, localStorage ở bản demo. */
export interface RewardRepo {
  transaction<T>(fn: () => T): T;
  getDay(deviceId: string, day: string): DayRecord | null;
  putDay(r: DayRecord): void;
  getRun(runId: string): RunRecord | null;
  putRun(r: RunRecord): void;
  claimByKey(key: string): ClaimRecord | null;
  claimByPhone(phone: string, day: string): ClaimRecord | null;
  claimByDevice(deviceId: string, day: string): ClaimRecord | null;
  putClaim(c: ClaimRecord): void;
  reservedCount(giftId: string, variantId: string): number;
}

export interface RewardCoreOptions {
  repo: RewardRepo;
  gifts: Gift[];
  now: () => number;
  random: Rng;
  newId: () => string;
  /** Tạo hoặc gán đúng 1 mã 50K cho lần chốt. Ném lỗi nếu hết mã. */
  issueVoucherCode: (claimId: string) => string;
  /** true = hiện mã ngay trên màn hình sau khi chốt. false = chỉ gửi qua kênh SMS/Zalo/email. */
  showVoucherCode?: boolean;
  allowSwap?: boolean;
  /** CHỈ dùng ở bản demo + ?debug=1 để giả lập kết quả lượt. Server không bao giờ bật. */
  trustClient?: () => boolean;
}

/**
 * Toàn bộ quy tắc nghiệp vụ mục 7 của brief. Server tham chiếu và bản demo localStorage
 * cùng chạy class này nên không bao giờ lệch luật với nhau.
 */
export class RewardCore {
  private o: RewardCoreOptions;
  constructor(options: RewardCoreOptions) { this.o = options; }

  getState(deviceId: string, day = vnDay(this.o.now())): DayState {
    const rec = this.day(deviceId, day);
    const claim = this.o.repo.claimByDevice(deviceId, day);
    return {
      day,
      turnsLeft: Math.max(0, GAME_CONFIG.run.turnsPerDay - rec.turnsUsed),
      turnsPerDay: GAME_CONFIG.run.turnsPerDay,
      bestCandies: rec.bestCandies,
      boxes: rec.boxes.map((id, index) => ({ index, gift: id ? this.view(id) : null })),
      claim: claim ? this.claimView(claim, deviceId) : null,
    };
  }

  /** Trừ lượt ngay khi bắt đầu, để thoát giữa chừng không được chơi lại miễn phí. */
  startRun(deviceId: string, configVersion: number): StartRunResult {
    if (configVersion !== GAME_CONFIG.version) throw new GameError('GAME_UPDATED');
    return this.o.repo.transaction(() => {
      const now = this.o.now();
      const rec = this.day(deviceId, vnDay(now));
      if (rec.turnsUsed >= GAME_CONFIG.run.turnsPerDay) throw new GameError('NO_TURNS');
      rec.turnsUsed++;
      this.o.repo.putDay(rec);
      const run: RunRecord = {
        runId: this.o.newId(), deviceId, day: rec.day, seed: Math.floor(this.o.random() * 2 ** 32), startedAt: now,
        finishedAt: null, candies: null, newBoxes: 0, clientCandies: null,
      };
      this.o.repo.putRun(run);
      return { runId: run.runId, seed: run.seed, state: this.getState(deviceId, rec.day) };
    });
  }

  finishRun(deviceId: string, input: FinishRunInput): FinishRunResult {
    return this.o.repo.transaction(() => {
      const run = this.o.repo.getRun(input.runId);
      if (!run || run.deviceId !== deviceId) throw new GameError('INVALID_RUN');
      // Gửi lại do mất mạng: trả đúng kết quả đã chốt.
      if (run.finishedAt !== null) return { candies: run.candies!, newBoxes: run.newBoxes, state: this.getState(deviceId, run.day) };

      const now = this.o.now();
      let candies: number;
      if (this.o.trustClient?.()) {
        candies = input.candies;
      } else {
        const replay = replayRun(run.seed, input.inputs);
        const { wallClockToleranceMs, runExpiresMin } = REWARD_CONFIG.antiCheat;
        const elapsed = now - run.startedAt;
        if (!replay || elapsed > runExpiresMin * 60_000) throw new GameError('INVALID_RUN');
        const playedMs = (replay.ticks / GAME_CONFIG.run.tickRate) * 1000;
        if (elapsed + wallClockToleranceMs < playedMs || input.durationMs + wallClockToleranceMs < playedMs) throw new GameError('INVALID_RUN');
        candies = Math.min(replay.candies, replay.maxCandies);
      }

      const rec = this.day(deviceId, run.day);
      let newBoxes = 0;
      rec.bestCandies = Math.max(rec.bestCandies, candies);
      // Đã chốt thưởng thì bộ quà bị khoá; chưa chốt thì chỉ THÊM số hộp chênh lệch, giữ nguyên quà đã khui.
      if (!this.o.repo.claimByDevice(deviceId, run.day)) {
        const target = boxesForCandies(rec.bestCandies);
        while (rec.boxes.length < target) { rec.boxes.push(null); newBoxes++; }
      }
      this.o.repo.putDay(rec);
      this.o.repo.putRun({ ...run, finishedAt: now, candies, newBoxes, clientCandies: input.candies });
      return { candies, newBoxes, state: this.getState(deviceId, run.day) };
    });
  }

  /** Khui lại hộp đã khui luôn trả về đúng quà cũ. */
  openBox(deviceId: string, day: string, index: number): OpenBoxResult {
    this.assertDayOpen(day);
    return this.o.repo.transaction(() => {
      const rec = this.day(deviceId, day);
      if (!Number.isInteger(index) || index < 0 || index >= rec.boxes.length) throw new GameError('BOX_LOCKED');
      if (!rec.boxes[index]) {
        rec.boxes[index] = this.pickGift(rec.boxes).id;
        this.o.repo.putDay(rec);
      }
      return { index, gift: this.view(rec.boxes[index]!), state: this.getState(deviceId, day) };
    });
  }

  claim(deviceId: string, input: ClaimInput): ClaimResult {
    const name = normalizeName(String(input.name ?? ''));
    if (!name) throw new GameError('INVALID_NAME');
    const phone = normalizePhone(String(input.phone ?? ''));
    if (!phone) throw new GameError('INVALID_PHONE');
    if (input.type !== 'gift' && input.type !== 'voucher') throw new GameError('BAD_REQUEST');

    return this.o.repo.transaction(() => {
      const { repo } = this.o;
      // Idempotent: cùng khoá, cùng thiết bị/ngày hoặc cùng SĐT/ngày đều trả về lần chốt cũ.
      const byKey = repo.claimByKey(input.idempotencyKey);
      const old = (byKey?.deviceId === deviceId ? byKey : null) ?? repo.claimByDevice(deviceId, input.day) ?? repo.claimByPhone(phone, input.day);
      if (old) {
        return {
          claim: this.claimView(old, deviceId),
          alreadyClaimed: old.idempotencyKey !== input.idempotencyKey,
          state: this.getState(deviceId, input.day),
        };
      }

      this.assertDayOpen(input.day);
      const rec = this.day(deviceId, input.day);
      if (rec.boxes.length === 0) throw new GameError('NO_REWARD');
      if (rec.boxes.some((b) => !b)) throw new GameError('BOXES_NOT_OPENED');

      const claim: ClaimRecord = {
        id: this.o.newId(), deviceId, day: input.day, phone, name, type: input.type, gifts: [],
        idempotencyKey: input.idempotencyKey, createdAt: this.o.now(), voucherCode: null, voucherStatus: null, sendAttempts: 0,
      };
      if (input.type === 'gift') {
        claim.gifts = this.reserve(rec, input.replacements ?? {});
        repo.putDay(rec);
      } else {
        claim.voucherCode = this.o.issueVoucherCode(claim.id);
        claim.voucherStatus = this.o.showVoucherCode ? 'shown' : 'pending';
      }
      repo.putClaim(claim);
      return { claim: this.claimView(claim, deviceId), alreadyClaimed: false, state: this.getState(deviceId, input.day) };
    });
  }

  // ---------------------------------------------------------------- nội bộ

  private day(deviceId: string, day: string): DayRecord {
    return this.o.repo.getDay(deviceId, day) ?? { deviceId, day, turnsUsed: 0, bestCandies: 0, boxes: [] };
  }

  /** Cho phép thao tác với hôm nay, hoặc hôm qua trong khoảng ân hạn sau nửa đêm. */
  private assertDayOpen(day: string): void {
    const now = this.o.now();
    if (day === vnDay(now)) return;
    const graceMs = REWARD_CONFIG.graceAfterMidnightMin * 60_000;
    if (day === vnDay(now - 86_400_000) && msSinceVnMidnight(now) < graceMs) return;
    throw new GameError('DAY_CLOSED');
  }

  private gift(id: string): Gift {
    const g = this.o.gifts.find((x) => x.id === id);
    if (!g) throw new GameError('SERVER', `Không có quà ${id} trong gifts.config.json`);
    return g;
  }
  private view(id: string) { return toGiftView(this.gift(id)); }

  private freeVariant(g: Gift, taken: ReservedGift[]): ReservedGift | null {
    if (!g.enabled) return null;
    if (!g.variants) return { giftId: g.id, variantId: null };
    // TODO(MAYBI): hiện gán biến thể đầu tiên còn hàng; chốt xem khách có được chọn size/màu không.
    for (const v of g.variants) {
      const inThisSet = taken.filter((t) => t.giftId === g.id && t.variantId === v.id).length;
      if (this.o.repo.reservedCount(g.id, v.id) + inThisSet < v.quantity) return { giftId: g.id, variantId: v.id };
    }
    return null;
  }

  private pickGift(current: (string | null)[]): Gift {
    const enabled = this.o.gifts.filter((g) => g.enabled && g.weight > 0);
    if (enabled.length === 0) throw new GameError('SERVER', 'Danh sách quà đang trống');
    const fresh = REWARD_CONFIG.allowDuplicateInSet ? enabled : enabled.filter((g) => !current.includes(g.id));
    const inStock = fresh.filter((g) => this.freeVariant(g, []));
    // Hết sạch hàng vẫn cho khui; bước chốt sẽ báo hết hàng và mời đổi voucher.
    const pool = inStock.length ? inStock : fresh.length ? fresh : enabled;
    return pickWeighted(this.o.random, pool, (g) => g.weight);
  }

  /** Giữ tồn cho CẢ bộ hoặc không giữ món nào (đang nằm trong transaction). */
  private reserve(rec: DayRecord, replacements: Record<number, string>): ReservedGift[] {
    const allowSwap = this.o.allowSwap ?? REWARD_CONFIG.allowSwapWhenOutOfStock;
    const reserved: ReservedGift[] = [];
    const missing: number[] = [];
    rec.boxes.forEach((original, i) => {
      let hold = this.freeVariant(this.gift(original!), reserved);
      const swapId = replacements[i];
      // Chỉ nhận mẫu thay thế khi mẫu đã khui thật sự hết hàng.
      if (!hold && allowSwap && swapId && this.o.gifts.some((g) => g.id === swapId)) {
        const dup = !REWARD_CONFIG.allowDuplicateInSet && rec.boxes.some((b, j) => j !== i && b === swapId);
        hold = dup ? null : this.freeVariant(this.gift(swapId), reserved);
        if (hold) rec.boxes[i] = swapId;
      }
      if (hold) reserved.push(hold);
      else missing.push(i);
    });
    if (missing.length) {
      const details: OutOfStockDetails = {
        missing,
        alternatives: allowSwap
          ? this.o.gifts.filter((g) => !rec.boxes.includes(g.id) && this.freeVariant(g, reserved)).map(toGiftView)
          : [],
      };
      throw new GameError('OUT_OF_STOCK', details);
    }
    return reserved;
  }

  private claimView(c: ClaimRecord, viewerId: string): ClaimView {
    return {
      type: c.type,
      gifts: c.gifts.map((g) => this.view(g.giftId)),
      voucherStatus: c.voucherStatus,
      // Nhập SĐT của người khác không được xem mã của họ.
      voucherCode: c.voucherStatus === 'shown' && c.deviceId === viewerId ? c.voucherCode : null,
      phoneMasked: c.phone.slice(0, 3) + '****' + c.phone.slice(-3),
    };
  }
}
