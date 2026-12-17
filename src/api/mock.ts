import { GIFTS } from '../../shared/gifts.ts';
import { MemoryRepo, type MemoryData } from '../../shared/memory-repo.ts';
import { GAME_CONFIG } from '../../shared/game.config.ts';
import { RewardCore } from '../../shared/reward-core.ts';
import { VOUCHER_CODE } from '../../shared/voucher.config.ts';
import { deviceId, load, randomId, remove, save } from './storage.ts';
import type { GameApi } from './types.ts';

const KEY = 'mock-db';
const FAKE_LATENCY_MS = 180;

/** Bản demo không cần server: chạy cùng RewardCore với backend, dữ liệu nằm trong localStorage. */
export function createMockApi(): GameApi {
  let trust = false;
  const gifts = structuredClone(GIFTS);
  const repo = new MemoryRepo(load<MemoryData>(KEY) ?? undefined, (d) => save(KEY, d));
  const core = new RewardCore({
    repo, gifts, now: Date.now, newId: randomId, trustClient: () => trust,
    random: () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32,
    issueVoucherCode: () => VOUCHER_CODE, showVoucherCode: true,
  });
  const dev = deviceId();

  const run = async <T>(fn: () => T): Promise<T> => {
    await new Promise((r) => setTimeout(r, FAKE_LATENCY_MS));
    return fn();
  };

  return {
    getState: (day) => run(() => core.getState(dev, day)),
    startRun: () => run(() => core.startRun(dev, GAME_CONFIG.version)),
    finishRun: (input) => run(() => core.finishRun(dev, input)),
    openBox: (day, index) => run(() => core.openBox(dev, day, index)),
    claim: (input) => run(() => core.claim(dev, input)),
    debug: {
      resetDay() { repo.data = { days: [], runs: [], claims: [] }; remove(KEY); },
      trustClient(on) { trust = on; },
      soldOut(on) {
        const opened = new Set(repo.data.days.flatMap((d) => d.boxes));
        gifts.forEach((g, i) => { g.variants = on && opened.has(g.id) ? [{ id: 'M', label: 'M', quantity: 0 }] : GIFTS[i].variants; });
      },
    },
  };
}
