import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { GAME_CONFIG } from '../../shared/game.config.ts';
import { GameError, type ClaimType, type ClaimView, type DayState, type FinishRunInput, type OutOfStockDetails } from '../../shared/types.ts';
import type { InputLog } from '../../shared/sim/run-sim.ts';
import { createApi, type GameApi } from '../api/index.ts';
import { load, randomId, save } from '../api/storage.ts';
import { GameAudio } from '../game/audio.ts';
import type { DebugStats, Engine } from '../game/engine.ts';
import { vi } from '../i18n/vi.ts';
import { DebugPanel } from './debug.tsx';
import { Hud } from './hud.ts';
import { PhoneRotate, SoundIcon } from './icons.tsx';
import { BoxesScreen, ClaimForm, DeadPopup, PauseScreen, ResultScreen, Sheet, StartScreen, StockScreen, SuccessScreen, Tutorial, type FormValues } from './screens.tsx';

type Screen =
  | { id: 'loading' } | { id: 'fatal'; message: string }
  | { id: 'start' } | { id: 'tutorial'; first: boolean } | { id: 'run' }
  | { id: 'saving' } | { id: 'saveError'; message: string; canRetry: boolean }
  | { id: 'dead'; collected: number } | { id: 'result'; run: number } | { id: 'boxes'; added: number }
  | { id: 'form'; type: ClaimType } | { id: 'stock'; details: OutOfStockDetails }
  | { id: 'success'; claim: ClaimView; foreign: boolean };

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const errorText = (e: unknown): string => vi.errors[e instanceof GameError ? e.code : 'SERVER'];
const hasWebgl = (): boolean => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

/** Điện thoại đang cầm ngang (máy tính bảng và desktop vẫn chơi được trong khung dọc). */
const landscapeQuery = '(orientation: landscape) and (pointer: coarse) and (max-height: 500px)';

export function App({ dataApi }: { dataApi: string | undefined }) {
  const host = useRef<HTMLDivElement>(null);
  const hudHost = useRef<HTMLDivElement>(null);
  const api = useRef<GameApi>(null as unknown as GameApi);
  const engine = useRef<Engine>(null as unknown as Engine);
  const hud = useRef<Hud>(null as unknown as Hud);
  const audio = useRef<GameAudio>(new GameAudio()).current;
  /** `deadWith`: số kẹo đã nhặt nếu lượt kết thúc vì hết mạng, null nếu chạy hết giờ. */
  const pendingFinish = useRef<{ input: FinishRunInput; deadWith: number | null } | null>(null);
  const claimKey = useRef(randomId());
  const form = useRef<FormValues>(load<FormValues>('form') ?? { name: '', phone: '' });

  const [screen, setScreen] = useState<Screen>({ id: 'loading' });
  const [state, setState] = useState<DayState | null>(null);
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(audio.muted);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [landscape, setLandscape] = useState(() => matchMedia(landscapeQuery).matches);
  const [stats, setStats] = useState<DebugStats | null>(null);
  const debug = useRef(new URLSearchParams(location.search).get('debug') === '1').current;
  const autoplay = useRef(false);
  const running = screen.id === 'run';
  const runningRef = useRef(false);
  runningRef.current = running;

  // ---------------------------------------------------------------- khởi động
  const boot = useCallback(async () => {
    setScreen({ id: 'loading' });
    if (!hasWebgl()) { setScreen({ id: 'fatal', message: vi.noWebgl }); return; }
    try {
      const [{ Engine: EngineClass }, client] = await Promise.all([import('../game/engine.ts'), createApi(dataApi)]);
      // Chữ trên huy hiệu 3D vẽ bằng canvas nên cần font trước
      await Promise.race([document.fonts.load('800 40px "Baloo 2"', 'MAYBI'), wait(1500)]);
      api.current = client;
      engine.current ??= new EngineClass(host.current!, audio);
      if (debug) engine.current.onStats = setStats;
      const [s] = await Promise.all([client.getState(), engine.current.prepare()]);
      await Promise.race([hud.current.prewarm(), wait(800)]);
      setState(s);
      setScreen({ id: 'start' });
    } catch (e) {
      console.error('[santa-run]', e);
      setScreen({ id: 'fatal', message: e instanceof GameError ? errorText(e) : vi.loadFailed });
    }
  }, []);

  useEffect(() => {
    hud.current = new Hud(() => setPaused(true));
    hudHost.current!.appendChild(hud.current.el);
    audio.init();
    void boot();
    return () => engine.current?.dispose();
  }, []);

  // ---------------------------------------------------------------- nhạc màn mở đầu và kết thúc
  useEffect(() => {
    // Nhạc trong lượt do startRun bật lúc "GO!"; lúc đếm ngược thì im.
    if (screen.id === 'run') return;
    // Mở hướng dẫn từ màn mở đầu thì nhạc vẫn chạy tiếp; lần đầu chơi thì hướng dẫn dẫn thẳng vào lượt
    if (screen.id === 'loading' || screen.id === 'fatal' || (screen.id === 'tutorial' && screen.first)) audio.stopMusic();
    else audio.startMusic('menu');
  }, [screen]);

  // Trình duyệt chặn tiếng cho tới lần chạm đầu tiên: chạm vào bất kỳ đâu là nhạc bắt đầu.
  // Dùng touchend/click vì iOS không tính pointerdown là thao tác cho phép phát tiếng.
  useEffect(() => {
    const events = ['touchend', 'click', 'keydown'] as const;
    const unlock = (): void => { if (audio.unlocked) off(); else audio.unlock(); };
    const off = (): void => events.forEach((e) => window.removeEventListener(e, unlock, true));
    events.forEach((e) => window.addEventListener(e, unlock, true));
    return off;
  }, []);

  // ---------------------------------------------------------------- tạm dừng
  useEffect(() => {
    const hide = (): void => {
      if (document.hidden) { if (runningRef.current) setPaused(true); else audio.suspend(); }
      else if (!runningRef.current) audio.resume();
    };
    const mq = matchMedia(landscapeQuery);
    const rotate = (): void => { setLandscape(mq.matches); if (mq.matches && runningRef.current) setPaused(true); };
    const key = (e: KeyboardEvent): void => { if (runningRef.current && (e.code === 'Escape' || e.code === 'KeyP')) setPaused((p) => !p); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', key);
    mq.addEventListener('change', rotate);
    return () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('keydown', key); mq.removeEventListener('change', rotate); };
  }, []);

  const pausedRef = useRef(false);
  useEffect(() => {
    pausedRef.current = paused;
    if (running) engine.current?.setPaused(paused);
  }, [paused, running]);

  useEffect(() => {
    if (!engine.current) return;
    hud.current.show(running);
    // Có bảng che: vẽ nền ở ~30 FPS cho mát máy
    engine.current.setThrottled(!running && screen.id !== 'start');
  }, [screen.id]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4200);
    return () => clearTimeout(t);
  }, [notice]);

  // ---------------------------------------------------------------- một lượt chạy
  const finish = useCallback(async (input: FinishRunInput, deadWith: number | null = null) => {
    pendingFinish.current = { input, deadWith };
    setScreen({ id: 'saving' });
    try {
      const r = await api.current.finishRun(input);
      pendingFinish.current = null;
      setState(r.state);
      if (deadWith !== null) setScreen({ id: 'dead', collected: deadWith });
      else setScreen(!r.state.claim && r.state.boxes.length > 0 ? { id: 'boxes', added: r.newBoxes } : { id: 'result', run: r.candies });
    } catch (e) {
      const canRetry = !(e instanceof GameError) || ['NETWORK', 'SERVER', 'RATE_LIMITED'].includes(e.code);
      setScreen({ id: 'saveError', message: errorText(e), canRetry });
    }
  }, []);

  const startRun = useCallback(async () => {
    audio.unlock();
    setBusy(true);
    try {
      const run = await api.current.startRun();
      setState(run.state);
      let auto: InputLog | null = null;
      if (debug && autoplay.current) {
        const bot = await import('../../shared/sim/bot.ts');
        auto = bot.playWithBot(run.seed, bot.PERFECT_BOT).log;
      }
      setPaused(false);
      setScreen({ id: 'run' });
      engine.current.ready(run.seed, {
        onCandies: (n) => hud.current.candies(n),
        onSeconds: (s) => hud.current.seconds(s),
        onMilestone: (m) => hud.current.milestone(m),
        onBadge: () => hud.current.badge(),
        onHit: () => hud.current.hit(),
        onLives: (n) => hud.current.lives(n),
        onEnd: ({ dead, collected, ...r }) => {
          audio.stopMusic();
          hud.current.bigText(dead ? vi.hud.dead : vi.hud.finish, 1300);
          void wait(1250).then(() => finish({ runId: run.runId, ...r }, dead ? collected : null));
        },
      }, auto);
      for (const [i, n] of ['3', '2', '1'].entries()) {
        // Bấm tạm dừng hoặc chuyển tab giữa lúc đếm ngược: đợi rồi đếm tiếp
        while (pausedRef.current) await wait(120);
        hud.current.bigText(n, 620);
        audio.countdown(i);
        await wait(620);
      }
      while (pausedRef.current) await wait(120);
      hud.current.bigText(vi.hud.go, 700);
      audio.countdown(3);
      audio.startMusic('run');
      engine.current.go();
    } catch (e) {
      setNotice(errorText(e));
      engine.current.toMenu();
      setScreen({ id: 'start' });
      if (e instanceof GameError && e.code === 'GAME_UPDATED') setScreen({ id: 'fatal', message: vi.errors.GAME_UPDATED });
      else await api.current.getState().then(setState).catch(() => {});
    } finally {
      setBusy(false);
    }
  }, []);

  const play = (): void => {
    audio.unlock();
    if (load<boolean>('tutorial-seen')) void startRun();
    else setScreen({ id: 'tutorial', first: true });
  };
  const playFromStart = (): void => {
    audio.unlock();
    audio.stopMusic();
    audio.playButton();
    play();
  };
  const home = (): void => {
    engine.current.toMenu();
    setScreen({ id: 'start' });
    api.current.getState().then(setState).catch(() => {}); // có thể đã sang ngày mới
  };

  // ---------------------------------------------------------------- khui và chốt
  const openBox = async (i: number): Promise<void> => {
    audio.unlock();
    audio.unbox();
    try {
      const [r] = await Promise.all([api.current.openBox(state!.day, i), wait(750)]);
      audio.giftAppear();
      engine.current.cheer();
      setState(r.state);
    } catch (e) { audio.stopUnbox(); setNotice(errorText(e)); }
  };

  const claim = async (type: ClaimType, v: FormValues, replacements?: Record<number, string>): Promise<void> => {
    if (busy) return;
    form.current = v;
    save('form', v);
    setBusy(true);
    setFormError(null);
    try {
      const r = await api.current.claim({ day: state!.day, type, ...v, idempotencyKey: claimKey.current, replacements });
      setState(r.state);
      // SĐT đã chốt từ thiết bị khác: thiết bị này chưa bị khoá
      setScreen({ id: 'success', claim: r.claim, foreign: r.alreadyClaimed && !r.state.claim });
    } catch (e) {
      if (e instanceof GameError && e.code === 'OUT_OF_STOCK') setScreen({ id: 'stock', details: e.details as OutOfStockDetails });
      else setFormError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const toForm = (type: ClaimType): void => { setFormError(null); setScreen({ id: 'form', type }); };
  const backToBoxes = (): void => setScreen({ id: 'boxes', added: 0 });

  // Hỏi lại trạng thái gửi mã cho tới khi kênh gửi báo thành công
  const pendingVoucher = screen.id === 'success' && !screen.foreign && screen.claim.voucherStatus === 'pending';
  useEffect(() => {
    if (!pendingVoucher || !state) return;
    let left = 20;
    const t = setInterval(async () => {
      if (left-- <= 0) { clearInterval(t); return; }
      const s = await api.current.getState(state.day).catch(() => null);
      if (s?.claim && s.claim.voucherStatus !== 'pending') { setState(s); setScreen({ id: 'success', claim: s.claim, foreign: false }); }
    }, 3000);
    return () => clearInterval(t);
  }, [pendingVoucher]);

  const toggleSound = (): void => { audio.unlock(); audio.setMuted(!muted); setMuted(!muted); };
  const showClaim = (): void => setScreen({ id: 'success', claim: state!.claim!, foreign: false });
  const showGifts = (): void => {
    if (state!.claim) showClaim();
    else if (state!.boxes.length > 0) backToBoxes();
    else setNotice(vi.start.noGifts(GAME_CONFIG.milestones[0].candies));
  };

  // ---------------------------------------------------------------- hiển thị
  const s = screen;
  return (
    <div class={`sr-stage s-${s.id}`}>
      <div class="sr-view" ref={host} />
      <div ref={hudHost} />
      {state && s.id === 'start' && <StartScreen state={state} busy={busy} onPlay={playFromStart} onHowTo={() => setScreen({ id: 'tutorial', first: false })} onGifts={showGifts} />}
      {s.id === 'tutorial' && <Tutorial first={s.first} busy={busy} onDone={() => { if (!s.first) { setScreen({ id: 'start' }); return; } save('tutorial-seen', true); void startRun(); }} />}
      {state && s.id === 'dead' && <DeadPopup state={state} collected={s.collected} busy={busy} onPlay={play} onBoxes={backToBoxes} onHome={home} />}
      {state && s.id === 'result' && <ResultScreen state={state} run={s.run} busy={busy} onPlay={play} onHome={home} onClaim={showClaim} />}
      {state && s.id === 'boxes' && <BoxesScreen state={state} added={s.added} busy={busy} onOpen={openBox} onPlay={play} onClaim={toForm} onHome={home} />}
      {s.id === 'form' && <ClaimForm key={s.type} type={s.type} initial={form.current} sending={busy} error={formError} onSubmit={(v) => void claim(s.type, v)} onBack={backToBoxes} />}
      {state && s.id === 'stock' && <StockScreen state={state} details={s.details} sending={busy} error={formError} onConfirm={(r) => void claim('gift', form.current, r)} onVoucher={() => toForm('voucher')} onBack={() => toForm('gift')} />}
      {state && s.id === 'success' && <SuccessScreen claim={s.claim} foreign={s.foreign} state={state} busy={busy} onPlay={play} onHome={home} onOtherPhone={() => { claimKey.current = randomId(); form.current = { ...form.current, phone: '' }; toForm(s.claim.type); }} />}
      {s.id === 'saving' && <div class="sr-saving" role="status"><i />{vi.result.saving}</div>}
      {s.id === 'saveError' && (
        <Sheet label={s.message}>
          <h2>{s.message}</h2>
          {s.canRetry && <button class="sr-btn big" type="button" onClick={() => void finish(pendingFinish.current!.input, pendingFinish.current!.deadWith)}>{vi.retry}</button>}
          <button class="sr-link" type="button" onClick={home}>{vi.result.home}</button>
        </Sheet>
      )}
      {s.id === 'loading' && <div class="sr-cover sr-loading"><i /><p>{vi.loading}</p></div>}
      {s.id === 'fatal' && <div class="sr-cover"><p>{s.message}</p><button class="sr-btn big" type="button" onClick={() => (s.message === vi.errors.GAME_UPDATED ? location.reload() : void boot())}>{s.message === vi.errors.GAME_UPDATED ? vi.reload : vi.retry}</button></div>}
      {running && paused && !landscape && <PauseScreen onResume={() => setPaused(false)} />}
      {landscape && <div class="sr-cover sr-rotate"><PhoneRotate /><h2>{vi.rotate.title}</h2><p>{vi.rotate.note}</p></div>}
      {s.id !== 'loading' && !running && <button class="sr-round sr-sound" type="button" aria-label={muted ? vi.sound.on : vi.sound.off} onClick={toggleSound}><SoundIcon muted={muted} /></button>}
      {running && paused && <button class="sr-round sr-sound over" type="button" aria-label={muted ? vi.sound.on : vi.sound.off} onClick={toggleSound}><SoundIcon muted={muted} /></button>}
      {notice && <div class="sr-notice" role="alert">{notice}</div>}
      {debug && s.id !== 'loading' && (
        <DebugPanel stats={stats} api={api.current} running={running}
          onAutoplay={(on) => { autoplay.current = on; }}
          onReset={() => { api.current.debug?.resetDay(); save('tutorial-seen', false); home(); }}
          onSimulate={async (candies) => {
            const dbg = api.current.debug;
            if (!dbg) return;
            dbg.trustClient(true);
            try {
              const r = await api.current.startRun();
              await finish({ runId: r.runId, candies, durationMs: 60_000, inputs: [] });
            } catch (e) { setNotice(errorText(e)); } finally { dbg.trustClient(false); }
          }} />
      )}
    </div>
  );
}
