/**
 * Ảnh thật của MAYBI: chỉ cần thả file vào thư mục, không phải sửa code.
 *   src/assets/logo.png (hoặc .svg / .webp / .jpg)
 *   src/assets/gifts/gift-01.jpg … gift-12.jpg (tên file = id trong shared/gifts.config.json)
 */
const logos = import.meta.glob<string>('../assets/logo.{svg,png,webp,jpg,jpeg,SVG,PNG,JPG,JPEG}', { eager: true, query: '?url', import: 'default' });
const gifts = import.meta.glob<string>('../assets/gifts/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP}', { eager: true, query: '?url', import: 'default' });

export const LOGO_URL: string | null = Object.values(logos)[0] ?? null;

const giftImages = new Map(Object.entries(gifts).map(([path, url]) => [path.split('/').pop()!.replace(/\.\w+$/, '').toLowerCase(), url]));

/** Link `image` khai báo trong gifts.config.json được ưu tiên hơn file trong thư mục. */
export const giftImage = (g: { id: string; image: string | null }): string | null => g.image ?? giftImages.get(g.id) ?? null;
