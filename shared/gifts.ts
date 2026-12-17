import raw from './gifts.config.json' with { type: 'json' };
import { isTodo, REWARD_CONFIG } from './reward.config.ts';
import type { GiftView } from './types.ts';

export interface Variant { id: string; label: string; quantity: number }
export interface Gift extends GiftView {
  enabled: boolean;
  weight: number;
  /** null = MAYBI chưa khai báo tồn kho → coi như không giới hạn (chỉ hợp lệ khi chạy demo). */
  variants: Variant[] | null;
}

const value = <T>(v: unknown, fallback: T): T => (isTodo(v) || v === undefined || v === null ? fallback : (v as T));

export const GIFTS: Gift[] = raw.gifts.map((g) => {
  const variants = value<Variant[] | null>(g.variants, null);
  const quantity = value<number | null>(g.quantity, null);
  return {
    id: g.id,
    name: g.name,
    image: value<string | null>(g.image, null),
    productUrl: value<string | null>(g.productUrl, value<string | null>(g.briefUrl, null)),
    enabled: g.enabled,
    weight: value<number>(g.weight, REWARD_CONFIG.defaultWeight),
    variants: variants ?? (quantity === null ? null : [{ id: 'default', label: '', quantity }]),
  };
});

export const toGiftView = (g: Gift): GiftView => ({ id: g.id, name: g.name, image: g.image, productUrl: g.productUrl });

/** Liệt kê mọi TODO(MAYBI) còn sót trong cấu hình (server in ra khi khởi động). */
export function listTodos(): string[] {
  const out: string[] = [];
  const walk = (node: unknown, path: string): void => {
    if (isTodo(node)) out.push(path);
    else if (Array.isArray(node)) node.forEach((n, i) => walk(n, `${path}[${i}]`));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) if (k !== '_note') walk(v, path ? `${path}.${k}` : k);
  };
  walk(REWARD_CONFIG, 'reward.config');
  walk(raw.gifts, 'gifts.config');
  return out;
}
