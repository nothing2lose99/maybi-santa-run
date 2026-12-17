import { GAME_CONFIG } from './game.config.ts';

const milestones = GAME_CONFIG.milestones;

/** Số hộp quà ứng với tổng kẹo của một lượt. */
export function boxesForCandies(candies: number): number {
  let boxes = 0;
  for (const m of milestones) if (candies >= m.candies) boxes = m.boxes;
  return boxes;
}

/** Mốc kẹo tiếp theo, hoặc null khi đã qua mốc cao nhất. */
export function nextMilestone(candies: number): number | null {
  for (const m of milestones) if (candies < m.candies) return m.candies;
  return null;
}

/** Số kẹo còn thiếu để đạt mốc đầu tiên. */
export function candiesMissing(candies: number): number {
  return Math.max(0, milestones[0].candies - candies);
}

const VN_OFFSET_MS = 7 * 3600_000; // Asia/Ho_Chi_Minh, không có giờ mùa hè
const DAY_MS = 86_400_000;

/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function vnDay(nowMs: number): string {
  return new Date(nowMs + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Số ms đã trôi qua kể từ 00:00 giờ Việt Nam. */
export function msSinceVnMidnight(nowMs: number): number {
  return (nowMs + VN_OFFSET_MS) % DAY_MS;
}

/**
 * Chuẩn hoá SĐT di động Việt Nam về dạng 0xxxxxxxxx.
 * Chấp nhận +84 / 84 / 0084 và dấu cách, chấm, gạch. Trả về null nếu không hợp lệ.
 */
export function normalizePhone(input: string): string | null {
  let s = input.replace(/[\s.\-()]/g, '');
  if (s.startsWith('+84')) s = '0' + s.slice(3);
  else if (s.startsWith('0084')) s = '0' + s.slice(4);
  else if (s.startsWith('84') && s.length === 11) s = '0' + s.slice(2);
  return /^0[35789]\d{8}$/.test(s) ? s : null;
}

export function normalizeName(input: string): string | null {
  const s = input.normalize('NFC').replace(/\s+/g, ' ').trim();
  return s.length > 0 && s.length <= 80 ? s : null;
}
