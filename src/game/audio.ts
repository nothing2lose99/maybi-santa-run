import { load, save } from '../api/storage.ts';

/**
 * Toàn bộ âm thanh được tổng hợp bằng WebAudio: không tải file, không trễ khi nhặt kẹo.
 * Nhạc nền là giai điệu "Jingle Bells" (1857, thuộc phạm vi công cộng).
 */
const N = (semitoneFromA4: number): number => 440 * 2 ** (semitoneFromA4 / 12);
const E5 = N(7), G5 = N(10), C5 = N(3), D5 = N(5), F5 = N(8), G4 = N(-2), A4 = N(0), B4 = N(2);
/** [nốt, số phách] */
const MELODY: [number, number][] = [
  [E5, 1], [E5, 1], [E5, 2], [E5, 1], [E5, 1], [E5, 2], [E5, 1], [G5, 1], [C5, 1.5], [D5, 0.5], [E5, 4],
  [F5, 1], [F5, 1], [F5, 1.5], [F5, 0.5], [F5, 1], [E5, 1], [E5, 1], [E5, 0.5], [E5, 0.5], [E5, 1], [D5, 1], [D5, 1], [E5, 1], [D5, 2], [G5, 2],
  [E5, 1], [E5, 1], [E5, 2], [E5, 1], [E5, 1], [E5, 2], [E5, 1], [G5, 1], [C5, 1.5], [D5, 0.5], [E5, 4],
  [F5, 1], [F5, 1], [F5, 1.5], [F5, 0.5], [F5, 1], [E5, 1], [E5, 1], [E5, 0.5], [E5, 0.5], [G5, 1], [G5, 1], [F5, 1], [D5, 1], [C5, 4],
];
const BASS = [C5, G4, C5, G4, C5, G4, C5, G4, F5, C5, G4, C5, D5, A4, G4, B4].map((f) => f / 4);

export class GameAudio {
  muted = load<boolean>('muted') ?? false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private timer = 0;
  private nextTime = 0;
  private noteIdx = 0;
  private beat = 0;
  private combo = 0;
  private lastPick = 0;

  /** Phải gọi trong một thao tác chạm của người dùng thì trình duyệt mới cho phát tiếng. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.16;
      this.musicBus.connect(this.master);
    }
    void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    save('muted', m);
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02);
  }

  startMusic(): void {
    if (!this.ctx || this.timer) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.noteIdx = 0;
    this.beat = 0;
    this.timer = window.setInterval(() => this.schedule(), 200);
  }
  stopMusic(): void { clearInterval(this.timer); this.timer = 0; }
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
  openBox(): void { this.noise(0.15, 3000, 0.12); [C5, E5, G5, C5 * 2, E5 * 2].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.2, 0.1 + i * 0.06)); }
  tick(): void { this.tone(660, 0.1, 'triangle', 0.2); }

  private schedule(): void {
    const ctx = this.ctx!;
    if (ctx.state !== 'running') { this.nextTime = Math.max(this.nextTime, ctx.currentTime + 0.1); return; }
    const spb = 60 / 208;
    while (this.nextTime < ctx.currentTime + 0.6) {
      const [f, beats] = MELODY[this.noteIdx];
      const t = this.nextTime - ctx.currentTime;
      this.tone(f, Math.min(0.5, beats * spb * 0.9), 'triangle', 0.9, t, this.musicBus);
      this.tone(f * 2, 0.18, 'sine', 0.35, t, this.musicBus); // ánh chuông
      for (let b = 0; b < beats; b++) {
        if ((this.beat + b) % 2 === 0) this.tone(BASS[Math.floor((this.beat + b) / 4) % BASS.length], 0.2, 'triangle', 0.9, t + b * spb, this.musicBus);
      }
      this.beat += beats;
      this.nextTime += beats * spb;
      this.noteIdx = (this.noteIdx + 1) % MELODY.length;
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
