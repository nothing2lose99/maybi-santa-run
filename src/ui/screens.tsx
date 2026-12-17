import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { GAME_CONFIG } from '../../shared/game.config.ts';
import { isTodo, REWARD_CONFIG } from '../../shared/reward.config.ts';
import { candiesMissing, normalizeName, normalizePhone } from '../../shared/rules.ts';
import type { ClaimType, ClaimView, DayState, GiftView, OutOfStockDetails } from '../../shared/types.ts';
import { LOGO_URL } from '../config/images.ts';
import { vi } from '../i18n/vi.ts';
import { GiftImage } from './gift-art.tsx';
import { CandyIcon, CheckIcon, GiftBox, HeartIcon, Swipe, Title } from './icons.tsx';

const LIVES = GAME_CONFIG.collision.lives;

export function Sheet({ children, label, tall }: { children: ComponentChildren; label: string; tall?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // Đưa tiêu điểm vào bảng mới để người dùng bàn phím / trình đọc màn hình không bị lạc
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, [label]);
  return <div class={`sr-sheet${tall ? ' tall' : ''}`} role="dialog" aria-label={label} tabIndex={-1} ref={ref}><div class="sr-sheet-in">{children}</div></div>;
}

const Turns = ({ state }: { state: DayState }) => (
  <p class="sr-turns" aria-label={vi.start.turnsLeft(state.turnsLeft, state.turnsPerDay)}>
    {Array.from({ length: state.turnsPerDay }, (_, i) => <i key={i} class={i < state.turnsLeft ? 'on' : ''} />)}
    <span>{vi.start.turnsLeft(state.turnsLeft, state.turnsPerDay)}</span>
  </p>
);

export function StartScreen(p: { state: DayState; busy: boolean; onPlay(): void; onHowTo(): void; onBoxes(): void; onClaim(): void }) {
  const { state } = p;
  const canPlay = state.turnsLeft > 0;
  return (
    <div class="sr-start">
      <header>{LOGO_URL ? <img class="sr-logo" src={LOGO_URL} alt={vi.title.by} /> : <p class="sr-brand">{vi.title.by}</p>}<Title top={vi.title.top} main={vi.title.main} /></header>
      <div class="sr-start-panel">
        {canPlay
          ? <button class="sr-btn big" type="button" disabled={p.busy} onClick={p.onPlay}>{vi.start.play}</button>
          : <p class="sr-note strong">{vi.start.noTurns}</p>}
        <Turns state={state} />
        {state.claim
          ? <button class="sr-link" type="button" onClick={p.onClaim}>{vi.start.claimed}. {vi.start.viewClaim}</button>
          : state.boxes.length > 0 && <button class="sr-btn soft" type="button" onClick={p.onBoxes}>{vi.start.myBoxes(state.boxes.length)}</button>}
        <button class="sr-link" type="button" onClick={p.onHowTo}>{vi.start.howTo}</button>
      </div>
    </div>
  );
}

export function Tutorial({ first, busy, onDone }: { first: boolean; busy: boolean; onDone(): void }) {
  const t = vi.tutorial;
  return (
    <Sheet label={t.title} tall>
      <h2>{t.title}</h2>
      <ul class="sr-how">
        <li><Swipe dir="x" /><div><b>{t.lane}</b><span>{t.laneNote}</span></div></li>
        <li><Swipe dir="up" /><div><b>{t.jump}</b><span>{t.jumpNote}</span></div></li>
        <li><Swipe dir="down" /><div><b>{t.slide}</b><span>{t.slideNote}</span></div></li>
        {LIVES > 0 && <li><span class="sr-life-ico"><HeartIcon /></span><div><b>{t.lives(LIVES)}</b><span>{t.livesNote(LIVES)}</span></div></li>}
        <li><span class="sr-badge-ico">MAYBI</span><div><b>{t.badge}</b></div></li>
      </ul>
      <p class="sr-note sr-keys">{t.keys}</p>
      <button class="sr-btn big" type="button" disabled={busy} onClick={onDone}>{first ? t.go : t.close}</button>
    </Sheet>
  );
}

export function PauseScreen({ onResume }: { onResume(): void }) {
  return (
    <div class="sr-cover">
      <h2>{vi.pause.title}</h2><p>{vi.pause.note}</p>
      <button class="sr-btn big" type="button" onClick={onResume}>{vi.pause.resume}</button>
    </div>
  );
}

/** Popup khi hết mạng. Hộp quà của lượt trước (nếu có) vẫn còn nguyên. */
export function DeadPopup(p: { state: DayState; collected: number; busy: boolean; onPlay(): void; onBoxes(): void; onHome(): void }) {
  const { state } = p;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  const note = GAME_CONFIG.collision.keepCandiesOnDeath ? vi.dead.kept : vi.dead.lost;
  return (
    <div class="sr-cover sr-modal">
      <div class="sr-popup" role="dialog" aria-modal="true" aria-label={vi.dead.title} tabIndex={-1} ref={ref}>
        <div class="sr-dead-hearts" aria-hidden="true">{Array.from({ length: LIVES }, (_, i) => <HeartIcon key={i} />)}</div>
        <h2>{vi.dead.title}</h2>
        <p class="sr-note">{note(LIVES, p.collected)}</p>
        {state.turnsLeft > 0
          ? <><Turns state={state} /><button class="sr-btn big" type="button" disabled={p.busy} onClick={p.onPlay}>{vi.result.playAgain}</button></>
          : <p class="sr-note strong">{vi.start.noTurns}</p>}
        {!state.claim && state.boxes.length > 0 && <button class="sr-btn soft" type="button" onClick={p.onBoxes}>{vi.start.myBoxes(state.boxes.length)}</button>}
        <button class="sr-link" type="button" onClick={p.onHome}>{vi.result.home}</button>
      </div>
    </div>
  );
}

const Scores = ({ state, run }: { state: DayState; run: number | null }) => (
  <p class="sr-sub">
    {run !== null && run !== state.bestCandies && <>{vi.result.thisRun(run)} · </>}
    {run !== null && run === state.bestCandies ? vi.result.candies(run) : vi.result.best(state.bestCandies)}
    {' · '}{vi.result.turns(state.turnsLeft)}
  </p>
);

/** Dưới 20 kẹo, hoặc chơi tiếp sau khi đã chốt thưởng. */
export function ResultScreen(p: { state: DayState; run: number; busy: boolean; onPlay(): void; onHome(): void; onClaim(): void }) {
  const { state, run } = p;
  const claimed = state.claim !== null;
  return (
    <Sheet label={claimed ? vi.result.claimedTitle : vi.result.missTitle(candiesMissing(run))}>
      <p class="sr-score"><CandyIcon /><b>{run}</b> {vi.hud.candies}</p>
      <h2>{claimed ? vi.result.claimedTitle : vi.result.missTitle(candiesMissing(run))}</h2>
      <p class="sr-note">{claimed ? vi.result.claimedNote : vi.result.missNote}</p>
      <p class="sr-sub">{vi.result.best(state.bestCandies)} · {vi.result.turns(state.turnsLeft)}</p>
      {state.turnsLeft > 0 && <button class="sr-btn big" type="button" disabled={p.busy} onClick={p.onPlay}>{vi.result.playAgain}</button>}
      {claimed && <button class="sr-btn soft" type="button" onClick={p.onClaim}>{vi.start.viewClaim}</button>}
      <button class="sr-link" type="button" onClick={p.onHome}>{vi.result.home}</button>
    </Sheet>
  );
}

export function BoxesScreen(p: {
  state: DayState; run: number | null; added: number; busy: boolean;
  onOpen(i: number): Promise<void>; onPlay(): void; onClaim(t: ClaimType): void; onHome(): void;
}) {
  const { state } = p;
  const [opening, setOpening] = useState<number | null>(null);
  const [fresh, setFresh] = useState<number[]>([]);
  const allOpen = state.boxes.every((b) => b.gift);
  // Đợi thẻ quà cuối cùng hiện xong mới đổi sang bố cục "đã khui hết"
  const done = allOpen && opening === null;
  const title = done ? vi.boxes.doneTitle(state.boxes.length) : vi.boxes.title(state.boxes.length);

  const open = async (i: number): Promise<void> => {
    if (opening !== null) return;
    setOpening(i);
    try { await p.onOpen(i); setFresh((f) => [...f, i]); } finally { setOpening(null); }
  };

  return (
    <Sheet label={title} tall>
      <h2>{title}</h2>
      <Scores state={state} run={p.run} />
      {p.added > 0 && state.boxes.length > p.added && !done && <p class="sr-chip">{vi.boxes.added(p.added)}</p>}
      <div class={`sr-boxes n${state.boxes.length}`}>
        {state.boxes.map((b) => b.gift
          ? (
            <article key={b.index} class={`sr-card gift${fresh.includes(b.index) ? ' pop' : ''}`}>
              <GiftImage gift={b.gift} />
              <h3>{b.gift.name}</h3>
              {b.gift.productUrl && <a class="sr-mini" href={b.gift.productUrl} target="_blank" rel="noopener">{vi.boxes.view}</a>}
            </article>
          )
          : (
            <button key={b.index} type="button" class={`sr-card box${opening === b.index ? ' opening' : ''}`} disabled={opening !== null} onClick={() => void open(b.index)}>
              <GiftBox /><span class="sr-btn small">{opening === b.index ? vi.boxes.opening : vi.boxes.open(b.index + 1)}</span>
            </button>
          ))}
      </div>
      {done ? (
        <>
          <button class="sr-btn big" type="button" onClick={() => p.onClaim('gift')}>{vi.boxes.claimGift}</button>
          <button class="sr-btn soft" type="button" onClick={() => p.onClaim('voucher')}>{vi.boxes.claimVoucher}</button>
        </>
      ) : <p class="sr-note">{vi.boxes.hint}</p>}
      {state.turnsLeft > 0 && state.boxes.length < GAME_CONFIG.milestones.length && (
        <button class={done ? 'sr-link' : 'sr-btn soft'} type="button" disabled={p.busy || opening !== null} onClick={p.onPlay}>{vi.boxes.playMore}</button>
      )}
      {done && <a class="sr-link" href={REWARD_CONFIG.links.giftList} target="_blank" rel="noopener">{vi.boxes.giftList}</a>}
      {!done && <button class="sr-link" type="button" onClick={p.onHome}>{vi.result.home}</button>}
    </Sheet>
  );
}

export interface FormValues { name: string; phone: string }

export function ClaimForm(p: { type: ClaimType; initial: FormValues; sending: boolean; error: string | null; onSubmit(v: FormValues): void; onBack(): void }) {
  const f = vi.form;
  const gift = p.type === 'gift';
  const [v, setV] = useState(p.initial);
  const [touched, setTouched] = useState({ name: false, phone: false });
  const [terms, setTerms] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null), phoneRef = useRef<HTMLInputElement>(null);
  const nameErr = normalizeName(v.name) ? null : f.nameError;
  const phoneErr = normalizePhone(v.phone) ? null : v.phone.trim() ? f.phoneError : f.phoneEmpty;

  const submit = (e: Event): void => {
    e.preventDefault();
    if (p.sending) return;
    setTouched({ name: true, phone: true });
    if (nameErr) nameRef.current?.focus();
    else if (phoneErr) phoneRef.current?.focus();
    else p.onSubmit(v);
  };

  return (
    <Sheet label={gift ? f.giftTitle : f.voucherTitle} tall>
      <h2>{gift ? f.giftTitle : f.voucherTitle}</h2>
      <p class="sr-note left">{gift ? f.giftIntro : f.voucherIntro}</p>
      <form onSubmit={submit} noValidate>
        <label class="sr-field">
          <span>{f.name}</span>
          <input ref={nameRef} type="text" name="name" autocomplete="name" maxLength={80} value={v.name} disabled={p.sending} aria-invalid={touched.name && !!nameErr} aria-describedby="sr-e-name"
            onInput={(e) => setV({ ...v, name: e.currentTarget.value })} onBlur={() => v.name && setTouched((t) => ({ ...t, name: true }))} />
          <em id="sr-e-name" role="alert">{touched.name && nameErr}</em>
        </label>
        <label class="sr-field">
          <span>{f.phone}</span>
          <input ref={phoneRef} type="tel" name="tel" inputMode="tel" autocomplete="tel" maxLength={20} value={v.phone} disabled={p.sending} aria-invalid={touched.phone && !!phoneErr} aria-describedby="sr-e-phone"
            onInput={(e) => setV({ ...v, phone: e.currentTarget.value })} onBlur={() => v.phone && setTouched((t) => ({ ...t, phone: true }))} />
          <em id="sr-e-phone" role="alert">{touched.phone && phoneErr}</em>
        </label>
        <button class="sr-link left" type="button" aria-expanded={terms} onClick={() => setTerms(!terms)}>{gift ? f.giftTerms : f.voucherTerms}</button>
        {terms && <ul class="sr-terms">{REWARD_CONFIG.terms[p.type].map((t) => <li key={t}>{isTodo(t) ? t.replace('TODO(MAYBI)', f.pendingTerm) : t}</li>)}</ul>}
        {p.error && <p class="sr-error" role="alert">{p.error}</p>}
        <button class="sr-btn big" type="submit" disabled={p.sending}>{p.sending ? f.sending : gift ? f.giftSubmit : f.voucherSubmit}</button>
      </form>
      <button class="sr-link" type="button" disabled={p.sending} onClick={p.onBack}>{f.back}</button>
    </Sheet>
  );
}

export function StockScreen(p: { state: DayState; details: OutOfStockDetails; sending: boolean; error: string | null; onConfirm(r: Record<number, string>): void; onVoucher(): void; onBack(): void }) {
  const { missing, alternatives } = p.details;
  const [pick, setPick] = useState<Record<number, string>>({});
  const canSwap = alternatives.length >= missing.length;
  const chosen = missing.every((i) => pick[i]);
  return (
    <Sheet label={vi.stock.title} tall>
      <h2>{vi.stock.title}</h2>
      <p class="sr-note">{canSwap ? vi.stock.note : vi.stock.noteNoSwap}</p>
      {missing.map((i) => (
        <section key={i} class="sr-swap">
          <p class="sr-soldout">{vi.stock.soldOut(p.state.boxes[i]?.gift?.name ?? '')}</p>
          {canSwap && (
            <div class="sr-swap-row">
              {alternatives.filter((g) => !Object.entries(pick).some(([k, id]) => id === g.id && Number(k) !== i)).map((g: GiftView) => (
                <button key={g.id} type="button" class={`sr-pick${pick[i] === g.id ? ' on' : ''}`} aria-pressed={pick[i] === g.id} onClick={() => setPick({ ...pick, [i]: g.id })}><GiftImage gift={g} /><span>{g.name}</span></button>
              ))}
            </div>
          )}
        </section>
      ))}
      {p.error && <p class="sr-error" role="alert">{p.error}</p>}
      {canSwap && <button class="sr-btn big" type="button" disabled={!chosen || p.sending} onClick={() => p.onConfirm(pick)}>{p.sending ? vi.form.sending : vi.stock.confirm}</button>}
      <button class={canSwap ? 'sr-btn soft' : 'sr-btn big'} type="button" disabled={p.sending} onClick={p.onVoucher}>{vi.stock.toVoucher}</button>
      <button class="sr-link" type="button" disabled={p.sending} onClick={p.onBack}>{vi.form.back}</button>
    </Sheet>
  );
}

/** Trình duyệt trong app hoặc iframe có thể chặn Clipboard API: thử tiếp cách cũ trước khi báo không được. */
async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* thử cách dưới */ }
  const t = document.createElement('textarea');
  t.value = text;
  t.readOnly = true;
  t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.appendChild(t);
  t.select();
  t.setSelectionRange(0, text.length);
  try { return document.execCommand('copy'); } catch { return false; } finally { t.remove(); }
}

function VoucherCode({ code }: { code: string }) {
  const s = vi.success;
  const box = useRef<HTMLElement>(null);
  const [result, setResult] = useState<'ok' | 'fail' | null>(null);
  useEffect(() => {
    if (result !== 'ok') return;
    const t = setTimeout(() => setResult(null), 2500);
    return () => clearTimeout(t);
  }, [result]);
  const copy = async (): Promise<void> => {
    const ok = await copyText(code);
    if (!ok && box.current) getSelection()?.selectAllChildren(box.current); // bôi đen sẵn để khách tự sao chép
    setResult(ok ? 'ok' : 'fail');
  };
  return (
    <div class="sr-voucher">
      <span>{s.codeLabel}</span>
      <b ref={box}>{code}</b>
      <button class={`sr-btn${result === 'ok' ? ' ok' : ''}`} type="button" onClick={() => void copy()}><span aria-live="polite">{result === 'ok' ? s.copied : s.copy}</span></button>
      {result === 'fail' && <em role="alert">{s.copyFailed}</em>}
    </div>
  );
}

export function SuccessScreen(p: { claim: ClaimView; foreign: boolean; state: DayState; busy: boolean; onPlay(): void; onHome(): void; onOtherPhone(): void }) {
  const { claim } = p;
  const s = vi.success;
  const st = claim.voucherStatus;
  const code = claim.voucherCode;
  const title = claim.type === 'gift' ? s.gift : code ? s.voucherShown : st === 'shown' ? s.voucherElsewhere : st === 'sent' ? s.voucherSent : st === 'failed' ? s.voucherFailed : s.voucherSending;
  const note = claim.type === 'gift' ? s.giftNote : code ? s.voucherCodeNote : st === 'shown' ? s.voucherElsewhereNote : st === 'failed' ? s.voucherFailedNote : s.voucherNote;
  return (
    <Sheet label={title} tall={claim.gifts.length > 0}>
      {p.foreign && <p class="sr-note strong">{s.already}</p>}
      <div class={`sr-check${st === 'pending' ? ' wait' : ''}`}>{st === 'pending' ? <i /> : <CheckIcon />}</div>
      <h2 aria-live="polite">{title}</h2>
      {claim.gifts.length > 0 && <div class={`sr-boxes n${claim.gifts.length}`}>{claim.gifts.map((g) => <article key={g.id} class="sr-card gift"><GiftImage gift={g} /><h3>{g.name}</h3></article>)}</div>}
      {code && <VoucherCode code={code} />}
      <p class="sr-note">{note(claim.phoneMasked)}</p>
      {p.foreign
        ? <button class="sr-btn big" type="button" onClick={p.onOtherPhone}>{s.otherPhone}</button>
        : <a class="sr-btn big" href="https://maybi.com" target="_blank" rel="noopener">{s.shop}</a>}
      {!p.foreign && p.state.turnsLeft > 0 && <button class="sr-btn soft" type="button" disabled={p.busy} onClick={p.onPlay}>{s.playMore}</button>}
      <button class="sr-link" type="button" onClick={p.onHome}>{vi.result.home}</button>
    </Sheet>
  );
}
