import { load, save } from '../api/storage.ts';
import countdownUrl from '../assets/sounds/321count.mp3?url';
import collisionUrl from '../assets/sounds/collision.mp3?url';
import gameoverUrl from '../assets/sounds/gameover.mp3?url';
import getCandyUrl from '../assets/sounds/get-candy.mp3?url';
import getMedalUrl from '../assets/sounds/get-maybi-medal.mp3?url';
import giftAppearUrl from '../assets/sounds/gift-appear.mp3?url';
import jumpRollUrl from '../assets/sounds/jump-roll.mp3?url';
import leftRightUrl from '../assets/sounds/left-right.mp3?url';
import playButtonUrl from '../assets/sounds/play-button.mp3?url';
import playScreenUrl from '../assets/sounds/play-screen.mp3?url';
import startEndUrl from '../assets/sounds/start-end-screen.mp3?url';
import unboxUrl from '../assets/sounds/unbox.mp3?url';

/** Tiếng ngắn của MAYBI: giải mã sẵn từ màn chờ để chạm là kêu ngay, không trễ khi nhặt kẹo. */
const SAMPLES = {
  playButton: playButtonUrl, unbox: unboxUrl, giftAppear: giftAppearUrl,
  candy: getCandyUrl, medal: getMedalUrl, hit: collisionUrl, gameover: gameoverUrl,
  jumpRoll: jumpRollUrl, lane: leftRightUrl, countdown: countdownUrl,
};
/** Mốc bắt đầu (giây) của từng tiếng "3 · 2 · 1 · GO" trong 321count.mp3; giữa các tiếng là khoảng lặng. */
const COUNTDOWN_CUES = [0, 1.02, 2.03, 3.02];
type SampleName = keyof typeof SAMPLES;

/** Nhạc nền dài (71–91 giây): phát dạng stream qua thẻ <audio>, không giải mã cả bài vào RAM. */
const TRACKS = { menu: startEndUrl, run: playScreenUrl };
export type TrackName = keyof typeof TRACKS;
const MUSIC_VOL: Record<TrackName, number> = { menu: 0.5, run: 0.45 };

const N = (semitoneFromA4: number): number => 440 * 2 ** (semitoneFromA4 / 12);
const C5 = N(3), E5 = N(7), G5 = N(10), G4 = N(-2);

interface Voice { src: AudioBufferSourceNode; gain: GainNode }
interface Music { el: HTMLAudioElement; gain: GainNode }

export class GameAudio {
  muted = load<boolean>('muted') ?? false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private samples: Partial<Record<SampleName, AudioBuffer>> = {};
  private music: Partial<Record<TrackName, Music>> = {};
  private track: TrackName | null = null;
  /** Nhạc bị giữ lại để không đè lên tiếng game over; hết hạn thì mới phát. */
  private holdUntil = 0;
  private holdTimer = 0;
  private suspended = false;
  private unboxing: Voice | null = null;
  /** Tiếng nhảy/lướt và tiếng đổi làn: thao tác nhanh thì cắt tiếng cũ, không chồng thành mớ ồn. */
  private last: Partial<Record<SampleName, Voice>> = {};

  /** Dựng sẵn bộ phát và tải file âm thanh. Chưa cần người dùng chạm màn hình. */
  init(): void {
    if (this.ctx) return;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(this.ctx.destination);
    for (const name of Object.keys(SAMPLES) as SampleName[]) void this.loadSample(this.ctx, name);
    for (const name of Object.keys(TRACKS) as TrackName[]) this.music[name] = this.makeMusic(this.ctx, name);
  }

  /** Phải gọi trong một thao tác chạm của người dùng thì trình duyệt mới cho phát tiếng. */
  unlock(): void {
    this.init();
    void this.ctx?.resume();
    // Nhạc màn mở đầu bị trình duyệt chặn lúc chưa chạm: chạm rồi thì phát lại
    this.playCurrent();
  }
  get unlocked(): boolean { return this.ctx?.state === 'running'; }

  setMuted(m: boolean): void {
    this.muted = m;
    save('muted', m);
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02);
  }

  startMusic(track: TrackName): void {
    if (!this.ctx || this.track === track) return;
    this.stopMusic();
    this.track = track;
    const m = this.music[track]!;
    m.el.currentTime = 0;
    m.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    m.gain.gain.setValueAtTime(MUSIC_VOL[track], this.ctx.currentTime);
    this.playCurrent();
  }
  stopMusic(): void {
    if (!this.track) return;
    const m = this.music[this.track]!;
    this.track = null;
    clearTimeout(this.holdTimer);
    m.gain.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.05);
    setTimeout(() => { if (!this.isCurrent(m)) m.el.pause(); }, 300);
  }
  suspend(): void {
    this.suspended = true;
    if (this.track) this.music[this.track]!.el.pause();
    void this.ctx?.suspend();
  }
  resume(): void {
    this.suspended = false;
    void this.ctx?.resume();
    this.playCurrent();
  }

  candy(): void { this.sample('candy'); }
  badge(): void { this.sample('medal'); }
  milestone(): void { [G5, C5 * 2, E5 * 2].forEach((f, i) => this.tone(f, 0.3, 'square', 0.1, i * 0.11)); }
  jump(): void { this.sample('jumpRoll', true); }
  slide(): void { this.sample('jumpRoll', true); }
  lane(): void { this.sample('lane', true); }
  hit(): void { this.sample('hit'); }
  finish(): void { [G4, C5, E5, G5].forEach((f, i) => this.tone(f, 0.36, 'triangle', 0.24, i * 0.12)); }
  /** Hết mạng: nhạc màn kết thúc đợi tiếng game over phát xong rồi mới vào. */
  lose(): void {
    this.sample('gameover');
    const d = this.samples.gameover?.duration ?? 0;
    if (this.ctx && d) this.holdUntil = performance.now() + d * 1000;
  }
  playButton(): void { this.sample('playButton'); }
  unbox(): void { this.unboxing = this.sample('unbox'); }
  /** File unbox.mp3 còn tiếng động ở giây 2,4: tắt dần để không chồng lên tiếng quà hiện ra. */
  stopUnbox(): void {
    if (!this.unboxing) return;
    this.fadeOut(this.unboxing, 0.04);
    this.unboxing = null;
  }
  giftAppear(): void { this.stopUnbox(); this.sample('giftAppear'); }
  tick(): void { this.tone(660, 0.1, 'triangle', 0.2); }
  /** Đếm ngược: step 0, 1, 2 là "3", "2", "1"; step 3 là "GO". Mỗi bước phát đúng đoạn của nó trong file. */
  countdown(step: number): void {
    const from = COUNTDOWN_CUES[step], to = COUNTDOWN_CUES[step + 1];
    if (from === undefined) return;
    this.sample('countdown', false, from, to === undefined ? undefined : to - from);
  }

  // ------------------------------------------------------------ nhạc nền

  private makeMusic(ctx: AudioContext, name: TrackName): Music {
    const el = new Audio(TRACKS[name]);
    el.loop = true;
    el.preload = name === 'menu' ? 'auto' : 'metadata';
    el.setAttribute('playsinline', '');
    const gain = ctx.createGain();
    gain.gain.value = 0;
    // Đi qua WebAudio để nút tắt tiếng có tác dụng cả trên iOS (iOS bỏ qua el.volume)
    ctx.createMediaElementSource(el).connect(gain).connect(this.master);
    return { el, gain };
  }
  private isCurrent(m: Music): boolean { return this.track !== null && this.music[this.track] === m; }

  private playCurrent(): void {
    if (!this.track || this.suspended) return;
    const m = this.music[this.track]!;
    const wait = this.holdUntil - performance.now();
    if (wait > 0) {
      clearTimeout(this.holdTimer);
      this.holdTimer = window.setTimeout(() => this.playCurrent(), wait);
      return;
    }
    if (m.el.paused) m.el.play().catch(() => { /* chưa có thao tác chạm: unlock() sẽ phát lại */ });
  }

  // ------------------------------------------------------------ tiếng ngắn

  private async loadSample(ctx: AudioContext, name: SampleName): Promise<void> {
    try {
      const res = await fetch(SAMPLES[name]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.samples[name] = await ctx.decodeAudioData(await res.arrayBuffer());
    } catch (e) { console.warn(`[santa-run] Không tải được âm thanh ${name}`, e); }
  }
  private sample(name: SampleName, cutPrevious = false, offset = 0, duration?: number): Voice | null {
    const ctx = this.ctx, buffer = this.samples[name];
    if (!ctx || !buffer) return null;
    if (cutPrevious && this.last[name]) this.fadeOut(this.last[name]!, 0.015);
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer;
    src.connect(gain).connect(this.master);
    src.start(0, offset, duration);
    const v = { src, gain };
    if (cutPrevious) this.last[name] = v;
    return v;
  }
  private fadeOut(v: Voice, tau: number): void {
    const t = this.ctx!.currentTime;
    v.gain.gain.setTargetAtTime(0, t, tau);
    try { v.src.stop(t + tau * 8); } catch { /* đã dừng */ }
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
}
