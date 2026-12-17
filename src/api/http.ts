import { GAME_CONFIG } from '../../shared/game.config.ts';
import { GameError, type ErrorCode, type FinishRunInput, type FinishRunResult } from '../../shared/types.ts';
import { deviceId, load, remove, save } from './storage.ts';
import type { GameApi } from './types.ts';

const TIMEOUT_MS = 12_000;
const PENDING = 'pending-finish';

export function createHttpApi(baseUrl: string): GameApi {
  const base = baseUrl.replace(/\/$/, '');
  const headers = { 'Content-Type': 'application/json', 'X-Device-Id': deviceId() };

  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new GameError('NETWORK');
    }
    const data = await res.json().catch(() => null) as { error?: ErrorCode; details?: unknown } | null;
    if (!res.ok || !data) throw new GameError(data?.error ?? 'SERVER', data?.details);
    return data as T;
  }

  /** Kết quả lượt được lưu lại tới khi server nhận: mất mạng hay đóng tab cũng không mất kẹo. */
  async function submitFinish(input: FinishRunInput): Promise<FinishRunResult> {
    save(PENDING, input);
    try {
      const r = await call<FinishRunResult>('POST', '/run/finish', input);
      remove(PENDING);
      return r;
    } catch (e) {
      if (e instanceof GameError && !['NETWORK', 'SERVER', 'RATE_LIMITED'].includes(e.code)) remove(PENDING);
      throw e;
    }
  }
  async function flushPending(): Promise<void> {
    const p = load<FinishRunInput>(PENDING);
    if (p) await submitFinish(p).catch(() => {});
  }

  return {
    async getState(day) { await flushPending(); return call('GET', '/state' + (day ? `?day=${day}` : '')); },
    async startRun() { await flushPending(); return call('POST', '/run/start', { configVersion: GAME_CONFIG.version }); },
    finishRun: submitFinish,
    openBox: (day, index) => call('POST', '/box/open', { day, index }),
    claim: (input) => call('POST', '/claim', input),
  };
}
