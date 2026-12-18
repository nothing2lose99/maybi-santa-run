/**
 * FILE CÂN BẰNG GAME DUY NHẤT.
 * Mọi con số ảnh hưởng tới độ khó / số kẹo / cảm giác điều khiển đều nằm ở đây.
 * Sau khi sửa: chạy `npm test` (luật "luôn có đường né") và `npm run playtest` (tỷ lệ đạt mốc).
 *
 * Quy ước: thời gian tính bằng GIÂY, khoảng cách bằng MÉT, tốc độ m/s.
 */

/** Ô vật cản trong một hàng: `.` trống · `B` hộp gỗ · `N` người tuyết · `K` thanh kẹo gậy · `I` khối băng thấp */
export type Cell = '.' | 'B' | 'N' | 'K' | 'I';
export type DodgeAction = 'lane' | 'jump' | 'slide';
export type PhaseId = 'easy' | 'hard' | 'expert';

export interface PatternRow {
  /** 3 ký tự: làn trái – giữa – phải. */
  o: string;
  /**
   * 3 ký tự kẹo: `.` không có · `o` hàng kẹo thẳng · `a` vòng cung kẹo (nhảy để ăn trọn).
   * Đây là các làn ĐƯỢC PHÉP đặt kẹo: mỗi hàng chỉ đặt kẹo ở một làn trong số đó (kẹo xen kẽ, không nằm ngang hàng nhau).
   */
  c?: string;
  /** Vị trí có thể đặt Huy hiệu MAYBI: `g` sát đất · `h` trên cao (phải nhảy). */
  badge?: string;
  /** Hệ số nhân khoảng cách tới hàng trước (mặc định 1). */
  gap?: number;
}

export interface Pattern {
  id: string;
  phases: PhaseId[];
  weight: number;
  rows: PatternRow[];
}

/**
 * Mục tiêu phân bổ quà MAYBI đặt ra, tính theo kết quả cao nhất trong ngày của mỗi người chơi:
 * khoảng 89% được 1 quà · 10% được 2 quà · 1% được 3 quà.
 * Cách đạt: đoạn dạy thao tác đủ kẹo cho mốc 20 → sau đó đường dày vật cản và ít kẹo → gần mốc 50 kẹo rải dày trở lại.
 */
export const GAME_CONFIG = {
  /** Tăng số này mỗi lần đổi cân bằng: client cũ sẽ được yêu cầu tải lại trang thay vì bị server chấm lệch. */
  version: 5,

  run: {
    durationSec: 30,
    tickRate: 60,
    turnsPerDay: 3,
  },

  /** Mốc kẹo → số hộp quà. */
  milestones: [
    { candies: 20, boxes: 1 },
    { candies: 50, boxes: 2 },
    { candies: 70, boxes: 3 },
  ],

  lanes: { width: 2.3 },

  player: {
    /** Tỷ lệ quãng đường còn lại đi được mỗi tick khi đổi làn (phản hồi tức thì, dừng êm). */
    laneSmoothing: 0.26,
    jumpSec: 0.68,
    jumpHeight: 2.0,
    slideSec: 0.62,
    /** Vuốt xuống khi đang trên không: rơi nhanh rồi trượt. */
    fastFallSpeed: 15,
    /** Lệnh nhảy/trượt bấm sớm được nhớ trong khoảng này. */
    inputBufferSec: 0.22,
    halfWidth: 0.35,
    halfDepth: 0.28,
    centerY: 0.8,
    slideCenterY: 0.45,
  },

  /** Tốc độ mục tiêu theo số kẹo đã gom trong lượt. */
  speed: {
    start: 15,
    easy: 17,
    hard: 21,
    expert: 24,
    /** Gia tốc tiến tới tốc độ mục tiêu (m/s mỗi giây). */
    accel: 2,
  },
  /**
   * Số kẹo để chuyển độ khó. Đặt thấp hơn mốc quà vì đường được sinh trước mặt khoảng 4–5 giây.
   * `expert` ảnh hưởng mạnh nhất tới tỷ lệ 3 quà: chỉ lệch 1 kẹo là tỷ lệ này đổi hẳn.
   */
  phaseAt: { hard: 18, expert: 47 },

  collision: {
    /** Số mạng (trái tim) mỗi lượt. Mỗi va chạm mất 1 mạng, hết mạng là kết thúc lượt. 0 = không giới hạn. */
    lives: 3 as number,
    /** Hết mạng thì kẹo của lượt đó: false = không được tính · true = vẫn được tính vào mốc mở hộp.
     * Phải là true thì mới đạt mục tiêu "gần như ai cũng có 1 quà" (để false: rất nhiều người về tay không). */
    keepCandiesOnDeath: true as boolean,
    /** Còn mạng: chạy chậm lại một nhịp rồi bất tử ngắn để không mất hai mạng liền nhau. */
    slowFactor: 0.45,
    slowSec: 0.8,
    invulnerableSec: 1.3,
  },

  /** Cách né + kích thước va chạm (đã thu nhỏ hơn hình vẽ một chút để dễ chịu với người chơi). */
  obstacles: {
    B: { name: 'Hộp gỗ lớn', dodge: 'lane', halfWidth: 0.75, halfDepth: 0.75, height: 2.1 },
    N: { name: 'Người tuyết', dodge: 'lane', halfWidth: 0.7, halfDepth: 0.6, height: 2.3 },
    K: { name: 'Thanh chắn kẹo gậy', dodge: 'slide', halfWidth: 0.85, halfDepth: 0.2, height: 2.0 },
    I: { name: 'Khối băng thấp', dodge: 'jump', halfWidth: 0.8, halfDepth: 0.5, height: 0.6 },
  } satisfies Record<
    Exclude<Cell, '.'>,
    { name: string; dodge: DodgeAction; halfWidth: number; halfDepth: number; height: number }
  >,

  candy: {
    value: 1,
    pickupX: 0.95,
    pickupY: 1.15,
    pickupZ: 0.75,
    height: 0.8,
  },

  badge: {
    value: 10,
    /** Xác suất đặt huy hiệu khi gặp một vị trí phù hợp. */
    chance: 0.4,
    minGapSec: 6,
    firstAfterSec: 6,
    maxPerRun: 1,
    /** Độ cao huy hiệu loại phải nhảy. */
    highY: 2.75,
    pickupX: 1.0,
    pickupY: 1.2,
    pickupZ: 0.9,
  },

  spawner: {
    /** Sinh đường chạy trước mặt người chơi bao xa. */
    aheadM: 92,
    /** Đoạn trống đầu lượt để người chơi vào nhịp. */
    leadInSec: 1.2,
    /** Khoảng cách giữa hai hàng, tính theo GIÂY để giữ đúng khi tăng tốc. */
    rowGapSec: { easy: 1.2, hard: 0.7, expert: 0.65 } as Record<PhaseId, number>,
    /** Nghỉ thêm giữa hai cụm. */
    chunkGapSec: { easy: 0.25, hard: 0.1, expert: 0.06 } as Record<PhaseId, number>,
    candiesPerLine: { easy: 3, hard: 2, expert: 4 } as Record<PhaseId, number>,
    /** Tỷ lệ hàng có kẹo, rải đều (không ngẫu nhiên) để lượt nào cũng có lượng kẹo tương đương. */
    lineRate: { easy: 1, hard: 0.2, expert: 1 } as Record<PhaseId, number>,
    candySpacingSec: 0.15,
    /** Cụm dạy thao tác, luôn xuất hiện theo thứ tự này ở đầu lượt. */
    intro: ['intro-line', 'intro-side', 'intro-jump', 'intro-slide'],
    maxRetries: 12,
    fallback: 'breather',
  },

  /** Tham số cho hàm kiểm tra "luôn có đường né" – tính theo khả năng của người chơi bình thường. */
  safety: {
    /** Thời gian tối thiểu giữa hai hàng vật cản, kể cả khi người chơi vừa được tăng tốc. */
    minReactionSec: 0.58,
    laneStepSec: 0.3,
    jumpToJumpSec: 0.72,
    jumpToSlideSec: 0.5,
    slideToJumpSec: 0.4,
    slideToSlideSec: 0.3,
  },

  input: {
    /** Nhận vuốt ngay khi ngón tay đi quá ngưỡng này (px CSS), không đợi nhấc tay. */
    swipeThresholdPx: 22,
  },

  /** Thư viện cụm vật cản. Trái/phải được lật gương ngẫu nhiên khi ghép. */
  patterns: [
    // ---- Dạy thao tác ----
    { id: 'intro-line', phases: [], weight: 0, rows: [{ o: '...', c: '.o.' }, { o: '...', c: '.o.', gap: 0.55 }, { o: '...', c: '.o.', gap: 0.55 }] },
    { id: 'intro-side', phases: [], weight: 0, rows: [{ o: '.B.', c: 'o..' }, { o: '...', c: 'o..', gap: 0.6 }] },
    { id: 'intro-jump', phases: [], weight: 0, rows: [{ o: '.I.', c: 'oao' }, { o: '...', c: '.o.', gap: 0.7 }] },
    { id: 'intro-slide', phases: [], weight: 0, rows: [{ o: '.K.', c: 'ooo' }, { o: '...', c: '.o.', gap: 0.7 }] },

    // ---- Dự phòng: luôn an toàn ----
    { id: 'breather', phases: ['easy', 'hard', 'expert'], weight: 0.4, rows: [{ o: '...', c: 'o..', badge: '..g' }] },

    // ---- Dễ: thưa, nhiều kẹo ----
    { id: 'e-single-crate', phases: ['easy'], weight: 3, rows: [{ o: 'B..', c: '.o.', badge: '..g' }, { o: '...', c: '.oo' }] },
    { id: 'e-snowman', phases: ['easy'], weight: 3, rows: [{ o: '.N.', c: 'o.o' }, { o: '...', c: 'o.o', gap: 0.6 }] },
    { id: 'e-ice', phases: ['easy', 'hard'], weight: 2, rows: [{ o: 'I..', c: 'ao.' }, { o: '...', c: '.o.', badge: 'h..', gap: 0.9 }] },
    { id: 'e-bar', phases: ['easy'], weight: 2, rows: [{ o: '..K', c: '.oo' }, { o: '...', c: '.o.', gap: 0.8 }] },
    { id: 'e-two', phases: ['easy'], weight: 2, rows: [{ o: 'N.B', c: '.o.' }, { o: '...', c: '.o.', badge: 'g..', gap: 0.7 }] },
    { id: 'e-gate', phases: ['easy'], weight: 2, rows: [{ o: 'B.B', c: '.o.' }, { o: '.N.', c: 'o..' }] },
    { id: 'e-ice-pair', phases: ['easy', 'hard'], weight: 2, rows: [{ o: 'I.N', c: 'ao.' }, { o: '.B.', c: 'o..' }] },
    { id: 'e-bar-side', phases: ['easy'], weight: 2, rows: [{ o: 'K.B', c: 'oo.' }, { o: '.I.', c: '.a.' }] },

    // ---- Khó: từ phaseAt.hard ----
    { id: 'h-door', phases: ['hard', 'expert'], weight: 3, rows: [{ o: 'B.B', c: '.o.' }, { o: '.N.', c: 'o..', badge: '..g' }] },
    { id: 'h-zigzag', phases: ['hard', 'expert'], weight: 3, rows: [{ o: 'BN.', c: '..o' }, { o: '..B', c: '.o.' }, { o: '.I.', c: 'a..', badge: '..g' }] },
    { id: 'h-jump-slide', phases: ['hard', 'expert'], weight: 3, rows: [{ o: 'BIB', c: '.a.' }, { o: 'N.K', c: '..o' }] },
    { id: 'h-slide-gate', phases: ['hard', 'expert'], weight: 2.5, rows: [{ o: 'KBK', c: 'o..' }, { o: '.B.', c: '..o', badge: 'h..' }] },
    { id: 'h-ice-row', phases: ['hard', 'expert'], weight: 2.5, rows: [{ o: 'III', c: 'a..' }, { o: '.B.', c: '..o' }] },
    { id: 'h-side-treat', phases: ['hard'], weight: 2, rows: [{ o: '.B.', c: 'o..' }, { o: 'I.N', c: 'a..' }] },
    { id: 'h-empty-run', phases: ['hard', 'expert'], weight: 0.8, rows: [{ o: 'N..', c: '.o.' }, { o: '...', c: '..o', badge: 'h..' }] },
    { id: 'h-triple', phases: ['hard', 'expert'], weight: 2.5, rows: [{ o: 'B.N', c: '.o.' }, { o: '.KB', c: '.o.' }, { o: 'I.B', c: 'a..' }] },
    { id: 'h-ice-gate', phases: ['hard', 'expert'], weight: 2.5, rows: [{ o: 'IBI', c: 'a.a' }, { o: '.N.', c: 'o.o' }] },
    { id: 'h-bars', phases: ['hard', 'expert'], weight: 2.5, rows: [{ o: 'KK.', c: 'oo.' }, { o: '.BB', c: 'o..' }, { o: 'N.I', c: '.oa' }] },

    // ---- Thử thách: từ phaseAt.expert ----
    { id: 'x-slalom', phases: ['expert'], weight: 3, rows: [{ o: '.BB', c: 'o..' }, { o: 'B.N', c: '.o.' }, { o: 'NB.', c: '..o' }] },
    { id: 'x-bars', phases: ['expert'], weight: 2.5, rows: [{ o: 'KKB', c: 'o..' }, { o: 'BII', c: '..a' }] },
    { id: 'x-bait', phases: ['expert'], weight: 2.5, rows: [{ o: 'N.B', c: '.o.' }, { o: 'IBK', c: 'a..', badge: '..g' }] },
    { id: 'x-wall', phases: ['expert'], weight: 2, rows: [{ o: 'BKB', c: '.o.' }, { o: '.N.', c: 'o..' }, { o: 'III', c: '..a' }] },
    { id: 'x-mixed', phases: ['expert'], weight: 2.5, rows: [{ o: 'IKB', c: 'ao.' }, { o: 'B.I', c: '.oa' }, { o: 'NK.', c: '.oo' }] },
    { id: 'x-tunnel', phases: ['expert'], weight: 2, rows: [{ o: 'BKB', c: '.o.' }, { o: 'BIB', c: '.a.' }, { o: 'BKB', c: '.o.' }] },
    { id: 'x-zig', phases: ['expert'], weight: 2.5, rows: [{ o: '.NB', c: 'o..' }, { o: 'B.N', c: '.o.' }, { o: 'NB.', c: '..o' }, { o: '.BN', c: 'o..' }] },
  ] as Pattern[],
};

export type GameConfig = typeof GAME_CONFIG;
