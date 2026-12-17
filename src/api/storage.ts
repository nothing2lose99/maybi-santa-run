/** localStorage có thể bị chặn (iframe khác tên miền trên Safari, chế độ riêng tư): khi đó dùng bộ nhớ tạm. */
const memory = new Map<string, string>();
const PREFIX = 'maybi-santa-run:';

export function load<T>(key: string): T | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(PREFIX + key); } catch { /* bị chặn */ }
  raw ??= memory.get(key) ?? null;
  if (raw === null) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}

export function save(key: string, value: unknown): void {
  const raw = JSON.stringify(value);
  memory.set(key, raw);
  try { localStorage.setItem(PREFIX + key, raw); } catch { /* bị chặn hoặc đầy */ }
}

export function remove(key: string): void {
  memory.delete(key);
  try { localStorage.removeItem(PREFIX + key); } catch { /* bị chặn */ }
}

/** crypto.randomUUID chỉ có trên HTTPS; getRandomValues thì luôn có. */
export function randomId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function deviceId(): string {
  let id = load<string>('device');
  if (!id) save('device', (id = randomId()));
  return id;
}
