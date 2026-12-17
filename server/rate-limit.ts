import type { NextFunction, Request, Response } from 'express';
import { GameError } from '../shared/types.ts';

/** Giới hạn theo IP, cửa sổ 1 phút, lưu trong RAM (đủ cho 1 tiến trình). Chạy nhiều instance thì thay bằng Redis/CDN. */
export function rateLimit(maxPerMinute: number) {
  const hits = new Map<string, number>();
  let windowStart = Date.now();
  return (req: Request, _res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (now - windowStart >= 60_000) { hits.clear(); windowStart = now; }
    const key = req.ip ?? 'unknown';
    const n = (hits.get(key) ?? 0) + 1;
    hits.set(key, n);
    next(n > maxPerMinute ? new GameError('RATE_LIMITED') : undefined);
  };
}
