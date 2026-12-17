export const HEART_PATH = 'M14 24C5.5 17.6 2 13.4 2 8.6 2 4.9 4.8 2 8.2 2c2.4 0 4.6 1.4 5.8 3.6C15.2 3.4 17.4 2 19.8 2 23.2 2 26 4.9 26 8.6c0 4.8-3.5 9-12 15.4z';
export const CandyIcon = () => (
  <svg viewBox="0 0 40 28" aria-hidden="true">
    <path d="M11 14 L1 5 Q4 14 1 23Z M29 14 L39 5 Q36 14 39 23Z" fill="#ff9aa8" stroke="#8b1e30" stroke-width="1.6" stroke-linejoin="round" />
    <circle cx="20" cy="14" r="11" fill="#fff" stroke="#8b1e30" stroke-width="1.6" />
    <path d="M20 3.6 A10.4 10.4 0 0 1 30.4 14 L20 14Z M20 24.4 A10.4 10.4 0 0 1 9.6 14 L20 14Z" fill="#ef3147" />
    <ellipse cx="16" cy="8.6" rx="3.4" ry="1.9" fill="#fff" opacity="0.8" transform="rotate(-30 16 8.6)" />
  </svg>
);
export const HeartIcon = () => (
  <svg viewBox="0 0 28 26" aria-hidden="true"><path d={HEART_PATH} fill="#ef3147" stroke="#fff" stroke-width="2" stroke-linejoin="round" /></svg>
);
export const SoundIcon = ({ muted }: { muted: boolean }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
    {muted ? <path d="M16 9.5l5 5m0-5l-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11" />}
  </svg>
);
export const CheckIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5" /></svg>;
export const PhoneRotate = () => (
  <svg viewBox="0 0 80 80" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="26" y="12" width="28" height="50" rx="6" /><path d="M36 54h8" /><path d="M12 46a30 30 0 0 0 18 24m-10 1l10-1-1-10" />
  </svg>
);

/** Hộp quà đỏ rượu + ruy băng vàng theo mockup trang 13. Nắp là nhóm riêng để bật tung khi khui. */
export const GiftBox = () => (
  <svg viewBox="0 0 120 116" class="sr-box-svg" aria-hidden="true">
    <ellipse cx="60" cy="110" rx="44" ry="5" fill="#5f2036" opacity="0.18" />
    <path d="M18 46h84v56a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6z" fill="#8b1e30" />
    <path d="M18 46h84v10H18z" fill="#5f2036" opacity="0.45" />
    <path d="M51 46h18v62H51z" fill="#f5cf86" /><path d="M64 46h5v62h-5z" fill="#d9a95a" opacity="0.6" />
    <g class="sr-box-lid">
      <path d="M60 24C50 4 26 4 28 17c1 9 20 9 32 7zM60 24C70 4 94 4 92 17c-1 9-20 9-32 7z" fill="#f5cf86" stroke="#d9a95a" stroke-width="2" />
      <rect x="11" y="26" width="98" height="22" rx="4" fill="#6b2138" /><rect x="50" y="26" width="20" height="22" fill="#f5cf86" />
      <rect x="11" y="26" width="98" height="5" rx="2.5" fill="#fff" opacity="0.14" /><circle cx="60" cy="24" r="6.5" fill="#f5cf86" stroke="#d9a95a" stroke-width="2" />
    </g>
  </svg>
);

/** Hình minh hoạ cử chỉ vuốt trong phần hướng dẫn. */
export const Swipe = ({ dir }: { dir: 'x' | 'up' | 'down' }) => (
  <svg viewBox="0 0 64 64" class={`sr-swipe sr-swipe-${dir}`} fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <g stroke="#8b1e30" stroke-width="4">
      {dir === 'x' ? <path d="M14 20H50M20 13l-7 7 7 7M44 13l7 7-7 7" /> : dir === 'up' ? <path d="M32 42V10M24 18l8-8 8 8" /> : <path d="M32 8v30M24 30l8 8 8-8" />}
    </g>
    <g class="sr-finger"><path d="M29 36a4 4 0 0 1 8 0v9l7 2a5 5 0 0 1 4 5l-1 8H31l-8-10a3.6 3.6 0 0 1 6-4z" fill="#fff" stroke="#3b2430" stroke-width="2.6" /></g>
  </svg>
);

export const Title = ({ top, main }: { top: string; main: string }) => (
  <svg viewBox="0 0 360 150" class="sr-title" role="img" aria-label={`${top} ${main}`}>
    <defs>
      <linearGradient id="sr-tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" /><stop offset="0.55" stop-color="#fff3df" /><stop offset="1" stop-color="#ffcf74" /></linearGradient>
      <path id="sr-arc1" d="M60 62 Q180 34 300 62" /><path id="sr-arc2" d="M4 128 Q180 98 356 128" />
    </defs>
    {[['#5f0f1f', 17, 5], ['#c3162a', 12, 0], ['none', 0, 0]].map(([stroke, w, dy], i) => (
      <g key={i} transform={`translate(0 ${dy})`} fill={i === 2 ? 'url(#sr-tg)' : (stroke as string)} stroke={stroke as string} stroke-width={w as number} stroke-linejoin="round" text-anchor="middle">
        <text font-size="46"><textPath href="#sr-arc1" startOffset="50%">{top}</textPath></text>
        <text font-size="51"><textPath href="#sr-arc2" startOffset="50%">{main}</textPath></text>
      </g>
    ))}
  </svg>
);
