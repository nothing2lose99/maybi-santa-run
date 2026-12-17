import { load, save } from '../api/storage.ts';
import giftAppearUrl from '../assets/sounds/gift-appear.mp3?url';
import playButtonUrl from '../assets/sounds/play-button.mp3?url';
import unboxUrl from '../assets/sounds/unbox.mp3?url';

/** File âm thanh của MAYBI, tải sẵn từ màn chờ để bấm là kêu ngay. */
const SAMPLES = { playButton: playButtonUrl, unbox: unboxUrl, giftAppear: giftAppearUrl };
type SampleName = keyof typeof SAMPLES;

/**
 * Nhạc nền và tiếng trong lượt chạy được tổng hợp bằng WebAudio: không tải file, không trễ khi nhặt kẹo.
 * Màn mở đầu là "Deck the Halls", trong lượt là "Jingle Bells" (thế kỷ 19, đều thuộc phạm vi công cộng).
 */
const N = (semitoneFromA4: number): number => 440 * 2 ** (semitoneFromA4 / 12);
const E5 = N(7), G5 = N(10), C5 = N(3), D5 = N(5), F5 = N(8), G4 = N(-2), A4 = N(0), B4 = N(2), FS5 = N(9), A5 = N(12), B5 = N(14);

interface Track {
  /** [nốt, số phách] */
  melody: [number, number][];
  bass: number[];
  /** Số phách mỗi nốt trong `bass`; nốt trầm gõ ở các phách chẵn. */
  bassBeats: number;
  bpm: number;
}
const JINGLE_BELLS: Track = { bpm: 208, bassBeats: 4, melody: [
  [E5, 1], [E5, 1], [E5, 2], [E5, 1], [E5, 1], [E5, 2], [E5, 1], [G5, 1], [C5, 1.5], [D5, 0.5], [E5, 4],
  [F5, 1], [F5, 1], [F5, 1.5], [F5, 0.5], [F5, 1], [E5, 1], [E5, 1], [E5, 0.5], [E5, 0.5], [E5, 1], [D5, 1], [D5, 1], [E5, 1], [D5, 2], [G5, 2],
  [E5, 1], [E5, 1], [E5, 2], [E5, 1], [E5, 1], [E5, 2], [E5, 1], [G5, 1], [C5, 1.5], [D5, 0.5], [E5, 4],
  [F5, 1], [F5, 1], [F5, 1.5], [F5, 0.5], [F5, 1], [E5, 1], [E5, 1], [E5, 0.5], [E5, 0.5], [G5, 1], [G5, 1], [F5, 1], [D5, 1], [C5, 4],
], bass: [C5, G4, C5, G4, C5, G4, C5, G4, F5, C5, G4, C5, D5, A4, G4, B4].map((f) => f / 4) };

const DECK_A: [number, number][] = [
  [G5, 1.5], [F5, 0.5], [E5, 1], [D5, 1], [C5, 1], [D5, 1], [E5, 1], [C5, 1],
  [D5, 0.5], [E5, 0.5], [F5, 0.5], [D5, 0.5], [E5, 1.5], [D5, 0.5], [C5, 1], [B4, 1], [C5, 2],
];
const DECK_BASS = [C5, C5, C5, C5, G4, C5, G4, C5];
const DECK_THE_HALLS: Track = { bpm: 152, bassBeats: 2, melody: [
  ...DECK_A, ...DECK_A,
  [D5, 1.5], [E5, 0.5], [F5, 1], [D5, 1], [E5, 1.5], [F5, 0.5], [G5, 1], [D5, 1],
  [E5, 0.5], [FS5, 0.5], [G5, 1], [A5, 0.5], [B5, 0.5], [C5 * 2, 1], [B5, 1], [A5, 1], [G5, 2],
  [G5, 1.5], [F5, 0.5], [E5, 1], [D5, 1], [C5, 1], [D5, 1], [E5, 1], [C5, 1],
  [A5, 0.5], [A5, 0.5], [A5, 0.5], [A5, 0.5], [G5, 1.5], [F5, 0.5], [E5, 1], [D5, 1], [C5, 2],
], bass: [...DECK_BASS, ...DECK_BASS, G4, G4, C5, G4, C5, D5, D5, G4, C5, C5, C5, C5, F5, C5, G4, C5].map((f) => f / 4) };

const TRACKS = { menu: DECK_THE_HALLS, run: JINGLE_BELLS };
export type TrackName = keyof typeof TRACKS;

export class GameAudio {
  muted = load<boolean>('muted') ?? false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  /** Mỗi lần phát nhạc dùng một bus riêng, nên tắt là im ngay cả những nốt đã hẹn giờ trước. */
  private musicBus!: GainNode;
  private track: TrackName | null = null;
  private samples: Partial<Record<SampleName, AudioBuffer>> = {};
  private unboxing: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private timer = 0;
  private nextTime = 0;
  private noteIdx = 0;
  private beat = 0;
  private combo = 0;
  private lastPick = 0;

  /** Dựng sẵn bộ phát và tải file âm thanh. Chưa cần người dùng chạm màn hình. */
  init(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
      for (const name of Object.keys(SAMPLES) as SampleName[]) void this.loadSample(this.ctx, name);
    }
  }

  /** Phải gọi trong một thao tác chạm của người dùng thì trình duyệt mới cho phát tiếng. */
  unlock(): void {
    this.init();
    void this.ctx?.resume();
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
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 0.16;
    this.musicBus.connect(this.master);
    this.nextTime = this.ctx.currentTime + 0.1;
    this.noteIdx = 0;
    this.beat = 0;
    this.timer = window.setInterval(() => this.schedule(), 200);
  }
  stopMusic(): void {
    if (!this.track) return;
    this.track = null;
    clearInterval(this.timer);
    this.musicBus.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.05);
  }
  suspend(): void { void this.ctx?.suspend(); }
  resume(): void { void this.ctx?.resume(); }

  candy(): void {
    const now = performance.now();
    this.combo = now - this.lastPick < 450 ? Math.min(this.combo + 1, 10) : 0;
    this.lastPick = now;
    this.tone(880 * 2 ** (this.combo / 12), 0.09, 'triangle', 0.22);
    this.tone(1760 * 2 ** (this.combo / 12), 0.06, 'sine', 0.1, 0.03);
  }
  badge(): void { [C5, E5, G5, C5 * 2].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.26, i * 0.07)); }
  milestone(): void { [G5, C5 * 2, E5 * 2].forEach((f, i) => this.tone(f, 0.3, 'square', 0.1, i * 0.11)); }
  jump(): void { this.sweep(320, 680, 0.16, 0.14); }
  slide(): void { this.noise(0.28, 1400, 0.16); }
  lane(): void { this.noise(0.07, 2600, 0.06); }
  hit(): void { this.sweep(220, 70, 0.28, 0.32); this.noise(0.2, 500, 0.3); }
  finish(): void { [G4, C5, E5, G5].forEach((f, i) => this.tone(f, 0.36, 'triangle', 0.24, i * 0.12)); }
  lose(): void { [G4, G4 * 0.89, G4 * 0.75, G4 * 0.6].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.26, i * 0.2)); }
  playButton(): void { this.sample('playButton'); }
  unbox(): void { this.unboxing = this.sample('unbox'); }
  /** File unbox.mp3 còn tiếng động ở giây 2,4: tắt dần để không chồng lên tiếng quà hiện ra. */
  stopUnbox(): void {
    if (!this.unboxing) return;
    const t = this.ctx!.currentTime;
    this.unboxing.gain.gain.setTargetAtTime(0, t, 0.04);
    this.unboxing.src.stop(t + 0.3);
    this.unboxing = null;
  }
  giftAppear(): void { this.stopUnbox(); this.sample('giftAppear'); }
  tick(): void { this.tone(660, 0.1, 'triangle', 0.2); }

  private async loadSample(ctx: AudioContext, name: SampleName): Promise<void> {
    try {
      const res = await fetch(SAMPLES[name]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.samples[name] = await ctx.decodeAudioData(await res.arrayBuffer());
    } catch (e) { console.warn(`[santa-run] Không tải được âm thanh ${name}`, e); }
  }
  private sample(name: SampleName): { src: AudioBufferSourceNode; gain: GainNode } | null {
    const ctx = this.ctx, buffer = this.samples[name];
    if (!ctx || !buffer) return null;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer;
    src.connect(gain).connect(this.master);
    src.start();
    return { src, gain };
  }

  private schedule(): void {
    const ctx = this.ctx!;
    const { melody, bass, bassBeats, bpm } = TRACKS[this.track!];
    if (ctx.state !== 'running') { this.nextTime = Math.max(this.nextTime, ctx.currentTime + 0.1); return; }
    const spb = 60 / bpm;
    while (this.nextTime < ctx.currentTime + 0.6) {
      const [f, beats] = melody[this.noteIdx];
      const t = this.nextTime - ctx.currentTime;
      this.tone(f, Math.min(0.5, beats * spb * 0.9), 'triangle', 0.9, t, this.musicBus);
      this.tone(f * 2, 0.18, 'sine', 0.35, t, this.musicBus); // ánh chuông
      for (let b = 0; b < beats; b++) {
        if ((this.beat + b) % 2 === 0) this.tone(bass[Math.floor((this.beat + b) / bassBeats) % bass.length], 0.2, 'triangle', 0.9, t + b * spb, this.musicBus);
      }
      this.beat += beats;
      this.nextTime += beats * spb;
      this.noteIdx = (this.noteIdx + 1) % melody.length;
      if (this.noteIdx === 0) this.beat = 0;
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, bus = this.master): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  private sweep(from: number, to: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur);
  }
  private noiseBuf: AudioBuffer | null = null;
  private noise(dur: number, cutoff: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    if (!this.noiseBuf) {
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuf;
    f.type = 'bandpass';
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + dur);
  }
}
