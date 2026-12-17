import { Group, PerspectiveCamera, Scene, HemisphereLight, DirectionalLight, Vector3, WebGLRenderer } from 'three';
import { ASSETS } from '../config/assets.config.ts';
import { GAME_CONFIG } from '../../shared/game.config.ts';
import { RunSim, type ActionCode, type InputLog, type SimListener } from '../../shared/sim/run-sim.ts';
import type { GameAudio } from './audio.ts';
import { attachInput } from './input.ts';
import { QualityGovernor } from './quality.ts';
import { blobShadow, Particles, Snow } from './render/fx.ts';
import { Props } from './render/props.ts';
import { Santa } from './render/santa.ts';
import { Scenery } from './render/scenery.ts';
import { uniforms } from './render/shader.ts';

const DT = 1 / GAME_CONFIG.run.tickRate;
const MAX_FRAME_SEC = 0.1;
const JUMP_TICKS = GAME_CONFIG.player.jumpSec * GAME_CONFIG.run.tickRate;
const SLIDE_TICKS = GAME_CONFIG.player.slideSec * GAME_CONFIG.run.tickRate;

export interface RunCallbacks {
  onCandies(total: number): void;
  onSeconds(left: number): void;
  onMilestone(candies: number): void;
  onBadge(): void;
  onHit(): void;
  /** Gọi khi bắt đầu lượt và sau mỗi va chạm. */
  onLives(left: number): void;
  /** `candies` là số kẹo được tính, `collected` là số đã nhặt (khác nhau khi hết mạng). */
  onEnd(r: { candies: number; collected: number; dead: boolean; durationMs: number; inputs: InputLog }): void;
}
export interface DebugStats { fps: number; worstMs: number; calls: number; triangles: number; ratio: number; spawned: number; collectible: number; hits: number; speed: number }

type Mode = 'menu' | 'ready' | 'running' | 'ended';

const vibrate = (p: number | number[]): void => { try { navigator.vibrate?.(p); } catch { /* bị chặn trong iframe */ } };
const damp = (a: number, b: number, rate: number, dt: number): number => a + (b - a) * (1 - Math.exp(-rate * dt));

export class Engine {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(64, 0.56, 0.3, 140);
  private scenery = new Scenery();
  private props = new Props();
  private santa = new Santa();
  private santaRoot = new Group();
  private shadow = blobShadow();
  private snow = new Snow(420);
  private particles = new Particles();
  private quality: QualityGovernor;
  private host: HTMLElement;
  private audio: GameAudio;
  private resizeObs: ResizeObserver;
  private detachInput: () => void;

  private mode: Mode = 'menu';
  private paused = false;
  private throttled = false;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private time = 0;

  private sim: RunSim | null = null;
  private cb: RunCallbacks | null = null;
  private prev = { dist: 0, x: 0, y: 0 };
  private viewDist = 0;
  private viewY = 0;
  private coast = 0;
  private lastSeconds = -1;
  private stepPuff = 0;
  private autoplay: InputLog | null = null;
  private autoIdx = 0;

  private camPos = new Vector3(0, 1.9, 5.0);
  private camLook = new Vector3(0, 1.25, 0);
  private camGoal = new Vector3();
  private lookGoal = new Vector3();
  private shake = 0;
  private facing = Math.PI; // Math.PI: quay mặt về camera

  private stats = { frames: 0, since: 0, worst: 0 };
  onStats: ((s: DebugStats) => void) | null = null;

  constructor(host: HTMLElement, audio: GameAudio) {
    this.host = host;
    this.audio = audio;
    this.renderer = new WebGLRenderer({ antialias: window.devicePixelRatio < 2, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.setClearColor('#8fb6ea');
    this.renderer.domElement.className = 'sr-canvas';
    host.appendChild(this.renderer.domElement);

    this.santaRoot.add(this.santa.root, this.shadow);
    this.scene.add(this.scenery.root, this.scenery.sky, this.props.root, this.santaRoot, this.snow.points);
    this.props.root.add(this.particles.points);
    // Ánh sáng chỉ cần khi nhân vật dùng file .glb (material chuẩn của Three.js).
    if (ASSETS.santa.url) {
      const sun = new DirectionalLight('#fff4e6', 2.4);
      sun.position.set(4, 8, 5);
      this.scene.add(new HemisphereLight('#dcebff', '#6f8fd0', 2.2), sun);
    }

    this.quality = new QualityGovernor(window.devicePixelRatio || 1, (ratio, snow) => {
      this.renderer.setPixelRatio(ratio);
      this.snow.setDensity(snow);
      this.updatePointScale();
    });
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
    this.detachInput = attachInput(host, (a) => this.input(a));
  }

  /** Nạp model tuỳ chọn, biên dịch shader và đẩy toàn bộ geometry lên GPU trước khi cho chơi. */
  async prepare(): Promise<void> {
    await Promise.all([this.santa.loadCustomModel(), this.props.loadCustomModels()]).catch((e: unknown) => {
      console.error('[santa-run] Không tải được model trong assets.config.ts, dùng model mặc định.', e);
    });
    this.scenery.update(0);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.render(this.scene, this.camera);
    this.props.reset();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------ điều khiển từ UI

  /** Dựng sẵn đường chạy, Santa quay lưng lại; gọi go() khi đếm ngược xong. */
  ready(seed: number, cb: RunCallbacks, autoplay: InputLog | null = null): void {
    this.cb = cb;
    this.props.reset();
    this.sim = new RunSim(seed, this.listener);
    this.autoplay = autoplay;
    this.autoIdx = 0;
    this.prev = { dist: 0, x: 0, y: 0 };
    this.viewDist = 0;
    this.coast = 0;
    this.acc = 0;
    this.lastSeconds = -1;
    this.paused = false;
    this.throttled = false;
    this.mode = 'ready';
    this.santa.set('idle');
    this.santa.setFlash(false);
    cb.onCandies(0);
    cb.onLives(this.sim.livesLeft);
    this.reportSeconds();
  }

  go(): void {
    if (this.mode !== 'ready') return;
    this.mode = 'running';
    this.santa.set('run');
  }

  toMenu(): void {
    this.mode = 'menu';
    this.sim = null;
    this.paused = false;
    this.props.reset();
    this.santa.set('idle');
    this.santa.setFlash(false);
  }

  setPaused(p: boolean): void {
    this.paused = p;
    this.acc = 0;
    if (p) this.audio.suspend(); else this.audio.resume();
  }

  /** Giảm còn ~30 FPS khi có bảng che phía trên, đỡ nóng máy. */
  setThrottled(t: boolean): void { this.throttled = t; }
  cheer(): void { this.santa.set('cheer'); }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.detachInput();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private input(a: ActionCode): void {
    if (this.mode === 'running' && !this.paused && !this.autoplay) this.sim!.input(a);
  }

  // ------------------------------------------------------------ sự kiện từ luật chơi

  private listener: SimListener = {
    obstacle: (o) => this.props.addObstacle(o),
    candy: (c) => this.props.addCandy(c),
    badge: (b) => this.props.addBadge(b),
    candyTaken: (c) => {
      this.props.hideCandy(c);
      this.particles.burst(7, this.sim!.x, c.y, -c.d - 0.3, 1, 0.75, 0.25, 4.2, 0.2, this.sim!.currentSpeed * 0.9);
      this.audio.candy();
    },
    badgeTaken: (b) => {
      this.props.hideBadge(b);
      this.particles.burst(36, this.sim!.x, b.y, -b.d - 0.4, 1, 0.78, 0.2, 7.5, 0.34, this.sim!.currentSpeed * 0.95);
      this.audio.badge();
      vibrate([18, 30, 18]);
      this.cb?.onBadge();
    },
    hit: (o) => {
      this.props.knock(o, this.sim!.x);
      this.santa.set('hit', true);
      this.particles.burst(26, this.sim!.x, 1.1, -this.sim!.dist - 0.8, 0.92, 0.96, 1, 7, 0.36, 4);
      this.shake = 1;
      this.audio.hit();
      vibrate(70);
      this.cb?.onHit();
      this.cb?.onLives(this.sim!.livesLeft);
    },
    milestone: (m) => { this.audio.milestone(); vibrate(25); this.cb?.onMilestone(m); },
    jump: () => { this.santa.set('jump', true); this.audio.jump(); },
    land: () => {
      if (this.santa.state === 'jump') this.santa.set('run');
      this.particles.burst(8, this.sim!.x, 0.1, -this.sim!.dist, 0.95, 0.98, 1, 3, 0.22, 5);
    },
    slide: () => { this.santa.set('slide', true); this.audio.slide(); },
    lane: () => this.audio.lane(),
  };

  // ------------------------------------------------------------ vòng lặp

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const raw = now - this.last;
    if (this.throttled && raw < 30) return;
    this.last = now;
    if (document.hidden) return;
    const dt = Math.min(raw / 1000, MAX_FRAME_SEC);
    if (!this.throttled) this.quality.sample(raw);
    if (this.paused) { this.collectStats(now, raw); return; } // hình đứng yên: không vẽ lại, không tốn pin

    this.time += dt;
    uniforms.uTime.value = this.time;
    this.simulate(dt);
    this.draw(dt);
    this.collectStats(now, raw);
  };

  private simulate(dt: number): void {
    const sim = this.sim;
    if (this.mode !== 'running' || !sim) return;
    this.acc += dt;
    while (this.acc >= DT && !sim.ended) {
      this.prev.dist = sim.dist; this.prev.x = sim.x; this.prev.y = sim.y;
      if (this.autoplay) {
        while (this.autoIdx < this.autoplay.length && this.autoplay[this.autoIdx] === sim.tick) {
          sim.input(this.autoplay[this.autoIdx + 1] as ActionCode);
          this.autoIdx += 2;
        }
      }
      const before = sim.candies;
      sim.step();
      this.acc -= DT;
      if (sim.candies !== before) this.cb?.onCandies(sim.candies);
      if (this.santa.state === 'slide' && !sim.sliding) this.santa.set('run');
    }
    this.reportSeconds();
    if (sim.ended) this.finish(sim);
  }

  private reportSeconds(): void {
    const s = this.sim!.secondsLeft;
    if (s === this.lastSeconds) return;
    this.lastSeconds = s;
    this.cb?.onSeconds(s);
    if (s <= 5 && s > 0 && this.mode === 'running') this.audio.tick();
  }

  private finish(sim: RunSim): void {
    this.mode = 'ended';
    this.prev.dist = sim.dist; this.prev.x = sim.x; this.prev.y = sim.y;
    this.coast = sim.currentSpeed;
    this.santa.setFlash(false);
    if (sim.dead) {
      this.santa.set('dead');
      this.audio.lose();
      vibrate([90, 60, 140]);
    } else {
      this.santa.set('cheer');
      this.audio.finish();
    }
    this.cb?.onEnd({ candies: sim.score, collected: sim.candies, dead: sim.dead, durationMs: Math.round((sim.tick / GAME_CONFIG.run.tickRate) * 1000), inputs: sim.log });
  }

  private draw(dt: number): void {
    const sim = this.sim;
    const running = this.mode === 'running';
    let x = 0, y = 0, lateral = 0, speed = 0;

    if (sim) {
      // Nội suy giữa hai tick: hình mượt ở 90/120 Hz dù luật chơi chạy 60 Hz.
      const k = running ? Math.min(1, this.acc / DT) : 1;
      x = this.prev.x + (sim.x - this.prev.x) * k;
      y = this.prev.y + (sim.y - this.prev.y) * k;
      if (running) {
        this.viewDist = this.prev.dist + (sim.dist - this.prev.dist) * k;
        speed = sim.currentSpeed;
        lateral = (sim.x - this.prev.x) / DT;
        this.santa.setFlash(sim.invulnLeft > 0 && Math.floor(sim.invulnLeft / 5) % 2 === 0);
        this.footPuff(dt, sim, x);
        this.viewY = y;
      } else if (this.mode === 'ended') {
        this.coast = damp(this.coast, 0, 7, dt);
        this.viewDist += this.coast * dt;
        y = this.viewY = damp(this.viewY, 0, 12, dt);
      }
    }

    const dist = this.viewDist;
    this.scenery.update(dist);
    this.props.root.position.z = dist;
    this.props.update(dt, dist);
    this.snow.uDist.value = dist;

    const turnBack = this.mode === 'ready' || running;
    this.facing = damp(this.facing, turnBack ? 0 : Math.PI, 7, dt);
    this.santaRoot.position.x = x;
    this.santaRoot.rotation.y = this.facing;
    const jumpU = sim ? Math.min(1, sim.jumpTick / JUMP_TICKS) : 0;
    const slideU = sim ? 1 - sim.slideLeft / SLIDE_TICKS : 0;
    this.santa.update(dt, speed, lateral, jumpU, slideU);
    this.santa.root.position.y = y;
    this.shadow.scale.setScalar(Math.max(0.45, 1 - y * 0.24));

    // Đường hơi lượn trái phải theo quãng đường (chỉ là hình ảnh, không ảnh hưởng luật)
    uniforms.uCurve.value.x = running || this.mode === 'ended' ? Math.sin(dist * 0.011) * 0.0011 : damp(uniforms.uCurve.value.x, 0, 2, dt);

    this.moveCamera(dt, x, y);
    this.renderer.render(this.scene, this.camera);
  }

  private moveCamera(dt: number, x: number, y: number): void {
    const run = this.mode === 'running' || this.mode === 'ready';
    if (run) {
      this.camGoal.set(x * 0.7, 4.55 + y * 0.18, 6.3);
      this.lookGoal.set(x * 0.6, 1.35 + y * 0.12, -6.5);
    } else {
      // Màn mở đầu / kết quả: Santa quay mặt lại, camera thấp và gần
      this.camGoal.set(x + 0.25, 1.75, 5.4);
      this.lookGoal.set(x, this.mode === 'menu' ? 1.5 : 0.2, 0);
    }
    const rate = this.mode === 'running' ? 11 : 4.5;
    const k = 1 - Math.exp(-rate * dt);
    this.camPos.lerp(this.camGoal, k);
    this.camLook.lerp(this.lookGoal, k);
    this.camera.position.copy(this.camPos);
    if (this.shake > 0.01) {
      this.shake *= Math.exp(-7 * dt);
      this.camera.position.x += Math.sin(this.time * 71) * 0.16 * this.shake;
      this.camera.position.y += Math.sin(this.time * 57) * 0.12 * this.shake;
    }
    this.camera.lookAt(this.camLook);
  }

  private footPuff(dt: number, sim: RunSim, x: number): void {
    if (sim.airborne) return;
    this.stepPuff -= dt;
    if (this.stepPuff > 0) return;
    this.stepPuff = sim.sliding ? 0.04 : 0.15;
    this.particles.burst(sim.sliding ? 3 : 2, x, 0.08, -this.viewDist + 0.2, 0.94, 0.97, 1, 1.8, 0.17, sim.currentSpeed * 0.35);
  }

  private resize(): void {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Giữ bề ngang đủ thấy 3 làn trên cả máy dài lẫn tablet
    const v = 2 * Math.atan(Math.tan((41 * Math.PI) / 360) / this.camera.aspect);
    this.camera.fov = Math.min(70, Math.max(54, (v * 180) / Math.PI));
    this.camera.updateProjectionMatrix();
    this.updatePointScale();
    if (this.paused) this.renderer.render(this.scene, this.camera);
  }

  private updatePointScale(): void {
    const s = (this.host.clientHeight * this.renderer.getPixelRatio()) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.snow.uScale.value = s;
    this.particles.uScale.value = s;
  }

  private collectStats(now: number, raw: number): void {
    if (!this.onStats) return;
    const s = this.stats;
    s.frames++;
    s.worst = Math.max(s.worst, raw);
    if (now - s.since < 500) return;
    const info = this.renderer.info.render;
    this.onStats({
      fps: Math.round((s.frames * 1000) / (now - s.since)), worstMs: Math.round(s.worst), calls: info.calls, triangles: info.triangles,
      ratio: this.quality.ratio, spawned: this.sim?.spawner.candies.length ?? 0, collectible: this.sim?.spawner.collectible ?? 0,
      hits: this.sim?.hits ?? 0, speed: this.sim?.currentSpeed ?? 0,
    });
    s.frames = 0; s.worst = 0; s.since = now;
  }
}
