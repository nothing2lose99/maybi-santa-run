/**
 * Chạy Vitest với đường dẫn ổ đĩa viết hoa.
 * Trên Windows, terminal VS Code hay mở ở `d:\...`; Vitest khi đó nạp trùng module và báo "failed to find the runner".
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
const r = spawnSync(process.execPath, [resolve(cwd, 'node_modules/vitest/vitest.mjs'), 'run', ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(r.status ?? 1);
