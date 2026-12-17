import { randomInt, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GIFTS, type Gift } from '../shared/gifts.ts';
import { RewardCore } from '../shared/reward-core.ts';
import { vnDay } from '../shared/rules.ts';
import { GameError, type ErrorCode } from '../shared/types.ts';
import { rateLimit } from './rate-limit.ts';
import { SheetSync, type SheetWriter } from './sheet-sync.ts';
import type { SqliteRepo } from './sqlite-repo.ts';
import { VoucherOutbox, type VoucherProvider, type VoucherSender } from './vouchers.ts';

export interface AppOptions {
  repo: SqliteRepo;
  provider: VoucherProvider;
  sender: VoucherSender;
  /** Hiện mã ngay trên màn hình (mặc định). false = chỉ gửi qua `sender`. */
  showVoucherCode?: boolean;
  /** Ghi lần chốt sang Google Sheet. Bỏ trống = tắt. */
  sheet?: SheetWriter;
  allowedOrigins?: string[];
  staticDir?: string;
  trustProxy?: boolean;
  gifts?: Gift[];
  now?: () => number;
  /** Số ngẫu nhiên [0, 1) cho đường chạy và quà. Chỉ thay trong test. */
  random?: () => number;
  /** Số request/phút cho mỗi IP. Nhiều khách có thể chung IP (wifi quán, mạng di động) nên không đặt quá thấp. */
  ratePerMinute?: number;
}

const STATUS: Partial<Record<ErrorCode, number>> = {
  NO_TURNS: 409, GAME_UPDATED: 409, INVALID_RUN: 422, BOX_LOCKED: 403, BOXES_NOT_OPENED: 409, NO_REWARD: 409, DAY_CLOSED: 410,
  INVALID_NAME: 422, INVALID_PHONE: 422, OUT_OF_STOCK: 409, VOUCHER_UNAVAILABLE: 503, RATE_LIMITED: 429, BAD_REQUEST: 400, SERVER: 500,
};

const DEVICE_ID = /^[A-Za-z0-9-]{16,64}$/;

export function createApp(o: AppOptions) {
  const now = o.now ?? Date.now;
  const core = new RewardCore({
    repo: o.repo, gifts: o.gifts ?? GIFTS, now, newId: randomUUID,
    random: o.random ?? (() => randomInt(2 ** 32) / 2 ** 32),
    issueVoucherCode: (id) => o.provider.issue(id), showVoucherCode: o.showVoucherCode ?? true,
  });
  const outbox = new VoucherOutbox(o.repo, o.sender);
  const sheetSync = o.sheet ? new SheetSync(o.repo, o.sheet, o.gifts ?? GIFTS) : null;
  /** Chạy nền sau mỗi lần chốt và theo chu kỳ: gửi voucher trước, rồi chép trạng thái mới nhất sang Sheet. */
  const flush = async (): Promise<void> => { await outbox.flush(); await sheetSync?.flush(); };

  const app = express();
  app.disable('x-powered-by');
  if (o.trustProxy) app.set('trust proxy', 1);

  const api = express.Router();
  api.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && o.allowedOrigins?.includes(origin)) {
      res.set({
        'Access-Control-Allow-Origin': origin, Vary: 'Origin',
        'Access-Control-Allow-Headers': 'Content-Type, X-Device-Id', 'Access-Control-Allow-Methods': 'GET, POST',
        'Access-Control-Max-Age': '86400',
      });
    }
    res.set('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
    next();
  });
  api.use(rateLimit(o.ratePerMinute ?? 240));
  api.use(express.json({ limit: '64kb' }));

  const device = (req: Request): string => {
    const id = req.get('X-Device-Id') ?? '';
    if (!DEVICE_ID.test(id)) throw new GameError('BAD_REQUEST', 'X-Device-Id');
    return id;
  };
  const str = (v: unknown): string => {
    if (typeof v !== 'string' || v.length === 0 || v.length > 200) throw new GameError('BAD_REQUEST');
    return v;
  };
  const body = (req: Request): Record<string, unknown> => (req.body && typeof req.body === 'object' ? req.body : {});

  api.get('/state', (req, res) => {
    const day = typeof req.query.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(req.query.day) ? req.query.day : vnDay(now());
    res.json(core.getState(device(req), day));
  });
  api.post('/run/start', (req, res) => { res.json(core.startRun(device(req), Number(body(req).configVersion))); });
  api.post('/run/finish', (req, res) => {
    const b = body(req);
    res.json(core.finishRun(device(req), { runId: str(b.runId), candies: Number(b.candies) | 0, durationMs: Number(b.durationMs) || 0, inputs: b.inputs as number[] }));
  });
  api.post('/box/open', (req, res) => {
    const b = body(req);
    res.json(core.openBox(device(req), str(b.day), Number(b.index)));
  });
  api.post('/claim', rateLimit(20), (req, res) => {
    const b = body(req);
    const replacements = b.replacements && typeof b.replacements === 'object' ? (b.replacements as Record<number, string>) : undefined;
    const result = core.claim(device(req), {
      day: str(b.day), type: b.type as 'gift' | 'voucher', name: String(b.name ?? ''), phone: String(b.phone ?? ''),
      idempotencyKey: str(b.idempotencyKey), replacements,
    });
    res.json(result);
    void flush().catch((e: unknown) => console.error('[flush]', e));
  });
  api.use((_req, _res, next) => next(new GameError('BAD_REQUEST')));
  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof GameError) {
      if (err.code === 'SERVER') console.error(err.details);
      res.status(STATUS[err.code] ?? 400).json({ error: err.code, details: err.code === 'SERVER' ? undefined : err.details });
      return;
    }
    const status = (err as { status?: number }).status;
    if (status && status < 500) { res.status(status).json({ error: 'BAD_REQUEST' }); return; }
    console.error(err);
    res.status(500).json({ error: 'SERVER' });
  });
  app.use('/api', api);

  if (o.staticDir) {
    // File có hash cache dài hạn; santa-run.js / index.html luôn kiểm tra bản mới.
    app.use(express.static(o.staticDir, {
      setHeaders: (res, path) => {
        res.set('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
        // <script type="module"> và font nhúng từ tên miền khác bắt buộc có CORS. File tĩnh vốn công khai nên mở cho mọi nơi.
        res.set('Access-Control-Allow-Origin', '*');
      },
    }));
  }
  return { app, outbox, core, flush };
}
