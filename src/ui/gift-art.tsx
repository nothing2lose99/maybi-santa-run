import type { GiftView } from '../../shared/types.ts';
import { giftImage } from '../config/images.ts';
import { vi } from '../i18n/vi.ts';

/**
 * Tranh minh hoạ DEMO cho 12 mẫu đầm, vẽ theo tên mẫu trong brief.
 * Khi có ảnh thật (src/assets/gifts/ hoặc `image` trong gifts.config.json) thì ảnh thật được dùng thay cho tranh này.
 */
type Neck = 'v' | 'strap' | 'square' | 'halter' | 'round';
type Sleeve = 'none' | 'long' | 'puff' | 'short' | 'flutter';
interface Look {
  color: string; dark: string; light: string; bg: [string, string];
  neck: Neck; sleeve: Sleeve; hem: number; flare: number;
  sheerFrom?: number; tiers?: number; print?: string[]; bow?: boolean; ruffle?: boolean;
}

const LOOKS: Record<string, Look> = {
  'gift-01': { color: '#c2602f', dark: '#96431c', light: '#e08a57', bg: ['#f6e3d0', '#e7c6a6'], neck: 'v', sleeve: 'none', hem: 214, flare: 46, ruffle: true },
  'gift-02': { color: '#7d1730', dark: '#560c1e', light: '#a93a55', bg: ['#f3dcd8', '#d9aeb0'], neck: 'strap', sleeve: 'none', hem: 232, flare: 36, sheerFrom: 158 },
  'gift-03': { color: '#2b2a33', dark: '#131219', light: '#55535f', bg: ['#f2e8da', '#dcc7a8'], neck: 'square', sleeve: 'long', hem: 172, flare: 29 },
  'gift-04': { color: '#f4ead6', dark: '#d6c5a3', light: '#fffaf0', bg: ['#f3b9a6', '#dd8672'], neck: 'round', sleeve: 'none', hem: 214, flare: 60, tiers: 1 },
  'gift-05': { color: '#f7f3ec', dark: '#d8cfc1', light: '#ffffff', bg: ['#e4d3bb', '#c5a985'], neck: 'halter', sleeve: 'none', hem: 236, flare: 38, sheerFrom: 160 },
  'gift-06': { color: '#f8f2e4', dark: '#d9cdb2', light: '#ffffff', bg: ['#c4dcbc', '#8fb488'], neck: 'round', sleeve: 'puff', hem: 196, flare: 58 },
  'gift-07': { color: '#2d3d70', dark: '#1b2750', light: '#4d62a0', bg: ['#dce8dc', '#a9c6ac'], neck: 'v', sleeve: 'long', hem: 182, flare: 54, tiers: 2, print: ['#dfe7ff', '#9db5ee'] },
  'gift-08': { color: '#efe6d2', dark: '#cdbd98', light: '#fffaf0', bg: ['#d3e3c4', '#a3c08d'], neck: 'v', sleeve: 'flutter', hem: 180, flare: 50, tiers: 1, print: ['#8b7a55', '#5d7f86'] },
  'gift-09': { color: '#c91f36', dark: '#951023', light: '#ea5266', bg: ['#dbe8d5', '#a9c7a2'], neck: 'square', sleeve: 'short', hem: 176, flare: 48, ruffle: true },
  'gift-10': { color: '#352f4b', dark: '#1e1a30', light: '#5c5479', bg: ['#e0e6d3', '#b1c299'], neck: 'v', sleeve: 'short', hem: 180, flare: 44, print: ['#b79be6', '#8fbf6a'] },
  'gift-11': { color: '#26262c', dark: '#101014', light: '#4d4d57', bg: ['#dfe9e0', '#a8c2ae'], neck: 'v', sleeve: 'flutter', hem: 210, flare: 31, bow: true },
  'gift-12': { color: '#f3a3bb', dark: '#d8718f', light: '#ffd0dd', bg: ['#fbf1f3', '#efd3da'], neck: 'halter', sleeve: 'none', hem: 176, flare: 56, tiers: 2, print: ['#ffe4ec', '#e0708f'] },
};
const FALLBACK = LOOKS['gift-09'];

const NECK: Record<Neck, string> = {
  v: 'M-31 50 L-17 45 L0 79 L17 45 L31 50',
  round: 'M-31 50 L-16 45 Q0 63 16 45 L31 50',
  square: 'M-31 50 L-19 46 L-17 68 L17 68 L19 46 L31 50',
  strap: 'M-25 72 Q-13 56 0 69 Q13 56 25 72',
  halter: 'M-24 74 Q-15 54 -9 40 L9 40 Q15 54 24 74',
};

function Sleeves({ l }: { l: Look }) {
  const half = (s: 1 | -1) => {
    const t = `scale(${s} 1)`;
    switch (l.sleeve) {
      case 'long': return <path transform={t} d="M29 50 Q44 55 48 92 L55 134 Q58 146 46 147 Q40 146 41 134 L36 98 L27 80Z" fill={l.color} opacity="0.78" />;
      case 'puff': return <path transform={t} d="M27 50 Q54 44 53 70 Q50 84 36 82 Q28 80 27 74Z" fill={l.light} stroke={l.dark} stroke-width="0.8" />;
      case 'short': return <path transform={t} d="M28 50 Q42 52 45 72 L31 78 L27 72Z" fill={l.color} stroke={l.dark} stroke-width="0.8" />;
      case 'flutter': return <path transform={t} d="M27 49 Q50 54 56 88 Q48 82 43 90 Q38 80 29 82Z" fill={l.light} opacity="0.9" stroke={l.dark} stroke-width="0.7" />;
      default: return null;
    }
  };
  return <g>{half(-1)}{half(1)}</g>;
}

export function DressArt({ id }: { id: string }) {
  const l = LOOKS[id] ?? FALLBACK;
  const { hem, flare } = l;
  const top = l.neck === 'strap' ? 72 : l.neck === 'halter' ? 74 : 50;
  const side = top === 50 ? 'Q27 66 27 78' : 'L26 80';
  const sideL = top === 50 ? 'Q-27 66 -31 50' : `L-${l.neck === 'strap' ? 25 : 24} ${top}`;
  const body = `${NECK[l.neck]} ${side} Q24 98 20 112 Q${flare * 0.62} ${112 + (hem - 112) * 0.35} ${flare} ${hem} Q${flare * 0.5} ${hem + 7} 0 ${hem + 3} Q${-flare * 0.5} ${hem + 7} ${-flare} ${hem} Q${-flare * 0.62} ${112 + (hem - 112) * 0.35} -20 112 Q-24 98 -27 78 ${sideL}Z`;
  const k = `sr-${id}`;
  const folds = [-0.62, -0.3, 0.02, 0.34, 0.66];
  const sheer = l.sheerFrom;

  return (
    <svg viewBox="14 8 172 236" role="img" aria-label={vi.boxes.demoArt} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`${k}-bg`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={l.bg[0]} /><stop offset="1" stop-color={l.bg[1]} /></linearGradient>
        <linearGradient id={`${k}-f`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color={l.dark} /><stop offset="0.35" stop-color={l.color} /><stop offset="0.6" stop-color={l.light} /><stop offset="1" stop-color={l.dark} /></linearGradient>
        <clipPath id={`${k}-c`}><path d={body} /></clipPath>
      </defs>
      <rect width="200" height="260" fill={`url(#${k}-bg)`} />
      <circle cx="100" cy="112" r="82" fill="#fff" opacity="0.28" />
      <ellipse cx="100" cy="248" rx="54" ry="5" fill="#000" opacity="0.12" />
      <g transform="translate(100 0)">
        {/* Móc treo + thân ma-nơ-canh */}
        <path d="M0 26 Q0 16 7 16 Q12 16 12 21" fill="none" stroke="#b08a4a" stroke-width="2.4" stroke-linecap="round" />
        <path d="M-32 49 Q-8 36 0 27 Q8 36 32 49" fill="none" stroke="#b08a4a" stroke-width="3.2" stroke-linecap="round" />
        {l.neck === 'strap' && <path d="M-19 64 L-16 43 M19 64 L16 43" stroke={l.color} stroke-width="2.4" />}
        <Sleeves l={l} />
        <path d={body} fill={`url(#${k}-f)`} opacity={sheer ? 0.55 : 1} />
        {sheer && <path d={`${NECK[l.neck]} ${side} Q24 98 20 112 Q29 134 27 ${sheer} Q0 ${sheer + 8} -27 ${sheer} Q-29 134 -20 112 Q-24 98 -27 78 ${sideL}Z`} fill={`url(#${k}-f)`} />}
        <g clip-path={`url(#${k}-c)`}>
          {folds.map((f) => <path key={f} d={`M${f * 18} 114 Q${f * flare * 0.8} ${(112 + hem) / 2} ${f * flare * 1.12} ${hem + 6}`} stroke={l.dark} stroke-width="1.6" opacity="0.38" fill="none" />)}
          {l.print && Array.from({ length: 46 }, (_, i) => {
            const x = ((i * 37) % 120) - 60, y = 52 + ((i * 53) % (hem - 50));
            return <g key={i} fill={l.print![i % 2]} opacity="0.85"><circle cx={x} cy={y} r="2.5" /><circle cx={x + 3.4} cy={y + 1.2} r="1.8" /><circle cx={x - 0.6} cy={y + 3.6} r="1.8" /></g>;
          })}
          {Array.from({ length: l.tiers ?? 0 }, (_, i) => {
            const y = 112 + ((hem - 112) * (i + 1)) / ((l.tiers ?? 0) + 1);
            return <path key={i} d={`M-80 ${y} ${Array.from({ length: 16 }, () => 'q5 6 10 0').join(' ')}`} fill="none" stroke={l.dark} stroke-width="1.8" opacity="0.7" />;
          })}
          {l.ruffle && <path d={`M-2 78 Q10 110 4 140 Q20 ${hem - 34} 10 ${hem + 4}`} fill="none" stroke={l.light} stroke-width="6" opacity="0.6" stroke-linecap="round" />}
          <path d="M-22 112 Q0 118 22 112" fill="none" stroke={l.dark} stroke-width="2.6" opacity="0.75" />
        </g>
        {l.neck === 'halter' && <path d="M-9 41 Q0 46 9 41" stroke={l.dark} stroke-width="3" fill="none" stroke-linecap="round" />}
        {l.bow && <g fill={l.light}><path d="M14 112 l14 -8 v16z" /><path d="M14 112 l-14 -8 v16z" /><circle cx="14" cy="112" r="3.4" fill={l.dark} /></g>}
      </g>
    </svg>
  );
}

export function GiftImage({ gift }: { gift: GiftView }) {
  const image = giftImage(gift);
  return (
    <div class="sr-gift-img">
      {image ? <img src={image} alt={gift.name} loading="eager" decoding="async" /> : <><DressArt id={gift.id} /><span class="sr-demo-art">{vi.boxes.demoArt}</span></>}
    </div>
  );
}
