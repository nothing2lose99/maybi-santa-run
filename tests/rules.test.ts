import { describe, expect, it } from 'vitest';
import { boxesForCandies, candiesMissing, nextMilestone, normalizeName, normalizePhone, vnDay } from '../shared/rules.ts';

describe('số hộp theo kẹo', () => {
  it.each([[0, 0], [19, 0], [20, 1], [49, 1], [50, 2], [54, 2], [69, 2], [70, 3], [500, 3]])('%i kẹo → %i hộp', (c, b) => {
    expect(boxesForCandies(c)).toBe(b);
  });
  it('mốc tiếp theo và số kẹo còn thiếu', () => {
    expect(nextMilestone(0)).toBe(20);
    expect(nextMilestone(24)).toBe(50);
    expect(nextMilestone(69)).toBe(70);
    expect(nextMilestone(70)).toBeNull();
    expect(candiesMissing(13)).toBe(7);
    expect(candiesMissing(20)).toBe(0);
  });
});

describe('ngày theo giờ Việt Nam', () => {
  it('đổi ngày đúng 00:00 ICT = 17:00 UTC', () => {
    expect(vnDay(Date.parse('2026-12-24T16:59:59.999Z'))).toBe('2026-12-24');
    expect(vnDay(Date.parse('2026-12-24T17:00:00.000Z'))).toBe('2026-12-25');
    expect(vnDay(Date.parse('2026-12-31T17:00:00.000Z'))).toBe('2027-01-01');
  });
});

describe('SĐT Việt Nam', () => {
  it.each([
    ['0912345678', '0912345678'], ['+84912345678', '0912345678'], ['84 912 345 678', '0912345678'], ['+84 (91) 234-5678', '0912345678'],
    ['0312345678', '0312345678'], ['0512345678', '0512345678'], ['0712345678', '0712345678'], ['0812345678', '0812345678'],
  ])('nhận %s', (i, o) => expect(normalizePhone(i)).toBe(o));
  it.each(['', '091234567', '09123456789', '0212345678', '0112345678', '1912345678', '09123abc78', '+85912345678', '+840912345678'])('từ chối "%s"', (i) => {
    expect(normalizePhone(i)).toBeNull();
  });
  it('họ tên không rỗng', () => {
    expect(normalizeName('   ')).toBeNull();
    expect(normalizeName('  Nguyễn   Thị  An ')).toBe('Nguyễn Thị An');
  });
});
