import { existsSync } from 'node:fs';
import { listTodos } from '../shared/gifts.ts';
import { createApp } from './app.ts';
import { appsScriptWriter } from './sheet-sync.ts';
import { SqliteRepo } from './sqlite-repo.ts';
import { FakeOkSender, FixedVoucherProvider, NotConfiguredSender, PoolVoucherProvider } from './vouchers.ts';

const env = process.env;
const port = Number(env.PORT ?? 8787);
const isProd = env.NODE_ENV === 'production';

const todos = listTodos();
if (todos.length) {
  console.warn(`\n⚠  Còn ${todos.length} mục TODO(MAYBI) trong cấu hình, ví dụ:\n   ${todos.slice(0, 6).join('\n   ')}\n   … xem shared/reward.config.ts và shared/gifts.config.json\n`);
  if (isProd && env.ALLOW_TODO_CONFIG !== '1') {
    console.error('Từ chối chạy production khi còn TODO(MAYBI). Đặt ALLOW_TODO_CONFIG=1 nếu thật sự muốn bỏ qua.');
    process.exit(1);
  }
}

const repo = new SqliteRepo(env.DB_PATH ?? 'data/santa-run.db');
const provider = env.VOUCHER_PROVIDER === 'pool' ? new PoolVoucherProvider(repo) : new FixedVoucherProvider();
const sender = env.VOUCHER_SENDER === 'fake-ok' ? new FakeOkSender() : new NotConfiguredSender();
const sheet = env.SHEET_WEBHOOK_URL && env.SHEET_WEBHOOK_SECRET ? appsScriptWriter(env.SHEET_WEBHOOK_URL, env.SHEET_WEBHOOK_SECRET) : undefined;
console.log(sheet ? 'Google Sheet: bật' : 'Google Sheet: tắt (điền SHEET_WEBHOOK_URL và SHEET_WEBHOOK_SECRET trong .env.server.local để bật)');
const staticDir = existsSync('dist/index.html') ? 'dist' : undefined;

const { app, flush } = createApp({
  repo, provider, sender, sheet, staticDir,
  showVoucherCode: sender instanceof NotConfiguredSender, // có kênh gửi thì mã chỉ đi qua kênh đó
  allowedOrigins: env.ALLOWED_ORIGINS?.split(',').map((s) => s.trim()),
  trustProxy: env.TRUST_PROXY === '1',
});

const server = app.listen(port, () => {
  console.log(`Santa Run API: http://localhost:${port}/api${staticDir ? ` · game: http://localhost:${port}/` : ' (chưa có dist/, chạy npm run build để phục vụ cả game)'}`);
});
const runFlush = (): void => { flush().catch((e: unknown) => console.error('[flush]', e)); };
runFlush(); // gửi nốt những gì còn tồn từ lần chạy trước
const timer = setInterval(runFlush, 15_000);

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => { clearInterval(timer); server.close(() => { repo.close(); process.exit(0); }); server.closeAllConnections(); });
}
