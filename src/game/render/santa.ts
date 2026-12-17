import { AnimationMixer, Group, LoopOnce, Mesh, type AnimationAction, type BufferGeometry, type ShaderMaterial } from 'three';
import { ASSETS } from '../../config/assets.config.ts';
import { ball, box, cone, cyl, Geo, ring } from './geo.ts';
import { loadModel } from './glb.ts';
import { santaFlash, sceneMaterial } from './shader.ts';

export type SantaState = 'idle' | 'run' | 'jump' | 'slide' | 'hit' | 'cheer' | 'dead';

/** Trạng thái nào được phép chen ngang trạng thái nào. Đổi làn là lớp nghiêng người cộng thêm, không phải trạng thái. */
const TRANSITIONS: Record<SantaState, readonly SantaState[]> = {
  idle: ['run', 'cheer'],
  run: ['jump', 'slide', 'hit', 'cheer', 'idle'],
  jump: ['run', 'slide', 'hit', 'cheer', 'idle'],
  slide: ['run', 'jump', 'hit', 'cheer', 'idle'],
  hit: ['run', 'jump', 'slide', 'cheer', 'idle', 'dead'],
  cheer: ['run', 'idle'],
  dead: ['idle'],
};
export const canTransition = (from: SantaState, to: SantaState): boolean => TRANSITIONS[from].includes(to);

const RED = '#e3202c', RED_DARK = '#c3121f', WHITE = '#ffffff', SKIN = '#ffcda6', BLACK = '#2a2230', GOLD = '#ffc83a', BOOT = '#3a2630', GLOVE = '#2f9e5b', SACK = '#b98a52';

function buildParts() {
  const torso = new Geo()
    .add(ball(0.5, 20, 14), RED, { p: [0, 0.42, 0], s: [1.06, 1.02, 0.94], shade: [0.78, 1.04] })
    .add(cyl(0.5, 0.6, 0.3, 20), RED_DARK, { p: [0, 0.08, 0], s: [1, 1, 0.92] })
    .add(cyl(0.575, 0.5, 0.06, 20), '#7a0f1a', { p: [0, -0.05, 0], s: [1, 1, 0.92] }) // đáy áo, thấy được khi lăn
    .add(ring(0.575, 0.085, 22, 8), WHITE, { p: [0, -0.06, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.92, 1] })
    .add(cyl(0.535, 0.55, 0.13, 22), BLACK, { p: [0, 0.3, 0], s: [1, 1, 0.91] })
    .add(box(0.24, 0.19, 0.05, 0.03), GOLD, { p: [0, 0.3, -0.5], glow: 0.35 })
    .add(box(0.12, 0.08, 0.06, 0.02), BLACK, { p: [0, 0.3, -0.505] })
    .add(box(0.15, 0.34, 0.07, 0.03), WHITE, { p: [0, 0.56, -0.455], r: [0.3, 0, 0] })
    .add(box(0.15, 0.24, 0.07, 0.03), WHITE, { p: [0, 0.1, -0.535], r: [0.12, 0, 0] })
    // Túi quà trên vai
    .add(ball(0.33, 14, 10), SACK, { p: [0.2, 0.68, 0.44], s: [0.95, 1.08, 0.85], shade: [0.72, 1.08] })
    .add(cyl(0.07, 0.13, 0.16, 8), SACK, { p: [0.02, 1.02, 0.3], r: [-0.35, 0, 0.55] })
    .add(ring(0.085, 0.028, 10, 6), GOLD, { p: [0.05, 0.98, 0.32], r: [1.2, 0.4, 0] })
    .build();

  const head = new Geo()
    .add(ball(0.33, 18, 14), SKIN, { p: [0, 0.2, 0] })
    // Tóc sau gáy + râu
    .add(ball(0.335, 16, 12), WHITE, { p: [0, 0.14, 0.05], s: [1.04, 0.86, 0.98] })
    .add(ball(0.3, 16, 12), WHITE, { p: [0, -0.02, -0.16], s: [1, 1.05, 0.72], shade: [0.9, 1] })
    .add(ball(0.17, 12, 8), WHITE, { p: [0.17, 0.05, -0.2] })
    .add(ball(0.17, 12, 8), WHITE, { p: [-0.17, 0.05, -0.2] })
    .add(ball(0.13, 10, 8), WHITE, { p: [0, -0.24, -0.24] })
    .add(ball(0.1, 10, 8), WHITE, { p: [0.09, 0.11, -0.335], s: [1.25, 0.62, 0.7], r: [0, 0, -0.3] })
    .add(ball(0.1, 10, 8), WHITE, { p: [-0.09, 0.11, -0.335], s: [1.25, 0.62, 0.7], r: [0, 0, 0.3] })
    .add(ball(0.06, 10, 8), '#9c2030', { p: [0, 0.035, -0.365], s: [1.25, 0.75, 0.5] })
    .add(ball(0.23, 14, 10), SKIN, { p: [0, 0.24, -0.15], s: [1.1, 0.72, 0.8] })
    .add(ball(0.065, 10, 8), '#ff9d86', { p: [0, 0.19, -0.35] })
    .add(ball(0.055, 8, 6), '#ffab95', { p: [0.17, 0.18, -0.27] })
    .add(ball(0.055, 8, 6), '#ffab95', { p: [-0.17, 0.18, -0.27] })
    .add(ball(0.037, 8, 6), BLACK, { p: [0.095, 0.275, -0.315], s: [1, 1.35, 0.7] })
    .add(ball(0.037, 8, 6), BLACK, { p: [-0.095, 0.275, -0.315], s: [1, 1.35, 0.7] })
    .add(ball(0.045, 8, 6), WHITE, { p: [0.1, 0.355, -0.3], s: [1.5, 0.5, 0.7], r: [0, 0, 0.2] })
    .add(ball(0.045, 8, 6), WHITE, { p: [-0.1, 0.355, -0.3], s: [1.5, 0.5, 0.7], r: [0, 0, -0.2] })
    // Mũ
    .add(ring(0.315, 0.095, 22, 9), WHITE, { p: [0, 0.4, 0.02], r: [Math.PI / 2 + 0.1, 0, 0] })
    .add(cyl(0.2, 0.33, 0.3, 18), RED, { p: [0, 0.55, 0.04], r: [0.16, 0, 0], shade: [0.85, 1.05] })
    .build();

  const hat = new Geo()
    .add(ball(0.2, 14, 10), RED, { p: [0, 0, 0] })
    .add(cone(0.2, 0.42, 14), RED, { p: [0, 0.1, 0.13], r: [1.05, 0, 0], shade: [0.9, 1.05] })
    .add(ball(0.115, 12, 9), WHITE, { p: [0, 0.18, 0.36] })
    .build();

  const arm = (side: 1 | -1): BufferGeometry => new Geo()
    .add(ball(0.17, 12, 9), RED, { p: [0, 0, 0] })
    .add(cyl(0.13, 0.16, 0.34, 12), RED, { p: [side * 0.05, -0.17, 0], r: [0, 0, side * 0.2] })
    .add(ball(0.135, 10, 8), RED, { p: [side * 0.085, -0.34, 0] })
    .add(cyl(0.12, 0.135, 0.28, 12), RED, { p: [side * 0.075, -0.37, -0.15], r: [Math.PI / 2 - 0.25, 0, 0] })
    .add(ring(0.115, 0.062, 14, 7), WHITE, { p: [side * 0.065, -0.34, -0.3], r: [0.25, 0, 0] })
    .add(ball(0.125, 12, 9), GLOVE, { p: [side * 0.06, -0.32, -0.42] })
    .build();

  const thigh = new Geo()
    .add(ball(0.2, 12, 9), RED_DARK, { p: [0, 0, 0] })
    .add(cyl(0.19, 0.15, 0.28, 12), RED_DARK, { p: [0, -0.14, 0] })
    .build();
  const shin = new Geo()
    .add(cyl(0.15, 0.14, 0.16, 12), RED_DARK, { p: [0, -0.05, 0] })
    .add(ring(0.135, 0.06, 14, 7), WHITE, { p: [0, -0.13, 0], r: [Math.PI / 2, 0, 0] })
    .add(cyl(0.135, 0.15, 0.2, 12), BOOT, { p: [0, -0.24, 0] })
    .add(ball(0.155, 12, 8), BOOT, { p: [0, -0.31, -0.07], s: [1, 0.62, 1.5] })
    .build();

  return { torso, head, hat, armL: arm(-1), armR: arm(1), thigh, shin };
}

const HIP_Y = 0.66;
const damp = (from: number, to: number, rate: number, dt: number): number => from + (to - from) * (1 - Math.exp(-rate * dt));

/** Tư thế = các góc khớp. Mỗi trạng thái cho ra một tư thế đích, rồi được làm mượt về đó. */
const JOINTS = ['lean', 'twist', 'bob', 'squash', 'armLx', 'armRx', 'armZ', 'legL', 'legR', 'kneeL', 'kneeR', 'head'] as const;
type Pose = Record<(typeof JOINTS)[number], number>;
const zero = (): Pose => ({ lean: 0, twist: 0, bob: 0, squash: 1, armLx: 0, armRx: 0, armZ: 0, legL: 0, legR: 0, kneeL: 0, kneeR: 0, head: 0 });

export class Santa {
  readonly root = new Group();
  state: SantaState = 'idle';
  private stateTime = 0;
  private time = 0;
  private stride = 0;
  private tilt = 0;
  private roll = 0;
  private hatSwing = 0;
  private hatVel = 0;
  private pose = zero();
  private target = zero();

  private spin = new Group(); // xoay quanh tâm người khi lăn
  private hips = new Group();
  private torso = new Group();
  private head = new Group();
  private hat = new Group();
  private armL = new Group();
  private armR = new Group();
  private legL = new Group();
  private legR = new Group();
  private kneeL = new Group();
  private kneeR = new Group();
  private material: ShaderMaterial;

  private mixer: AnimationMixer | null = null;
  private actions: Partial<Record<SantaState, AnimationAction>> = {};

  constructor() {
    this.material = sceneMaterial({ rim: true });
    const g = buildParts();
    const mesh = (geo: BufferGeometry, parent: Group): void => { const m = new Mesh(geo, this.material); m.frustumCulled = false; parent.add(m); };
    mesh(g.torso, this.torso); mesh(g.head, this.head); mesh(g.hat, this.hat);
    mesh(g.armL, this.armL); mesh(g.armR, this.armR);
    mesh(g.thigh, this.legL); mesh(g.thigh, this.legR); mesh(g.shin, this.kneeL); mesh(g.shin, this.kneeR);

    this.head.position.set(0, 0.98, -0.02);
    this.hat.position.set(0, 0.7, 0.07);
    this.armL.position.set(-0.47, 0.72, 0);
    this.armR.position.set(0.47, 0.72, 0);
    this.legL.position.set(-0.21, 0, 0);
    this.legR.position.set(0.21, 0, 0);
    this.kneeL.position.set(0, -0.28, 0);
    this.kneeR.position.set(0, -0.28, 0);
    this.head.add(this.hat);
    this.torso.add(this.head, this.armL, this.armR);
    this.legL.add(this.kneeL);
    this.legR.add(this.kneeR);
    this.hips.add(this.torso, this.legL, this.legR);
    this.spin.add(this.hips);
    this.root.add(this.spin);
  }

  /** Nếu assets.config.ts có url, thay model dựng bằng code bằng file .glb. */
  async loadCustomModel(): Promise<void> {
    const a = ASSETS.santa;
    if (!a.url) return;
    const gltf = await loadModel(a.url);
    gltf.scene.scale.setScalar(a.scale);
    gltf.scene.rotation.y = a.rotationY;
    this.root.remove(this.spin);
    this.root.add(gltf.scene);
    this.mixer = new AnimationMixer(gltf.scene);
    for (const [state, clipName] of Object.entries(a.clips) as [SantaState, string][]) {
      const clip = gltf.animations.find((c) => c.name === clipName);
      if (clip) this.actions[state] = this.mixer.clipAction(clip);
    }
    if (this.actions.dead) { this.actions.dead.setLoop(LoopOnce, 1); this.actions.dead.clampWhenFinished = true; }
    else this.actions.dead = this.actions.idle; // model không có clip ngã: đứng yên
    this.actions[this.state]?.play();
  }

  set(next: SantaState, restart = false): boolean {
    if (next === this.state && !restart) return true;
    if (next !== this.state && !canTransition(this.state, next)) return false;
    const prev = this.actions[this.state], now = this.actions[next];
    if (now && now !== prev) { now.reset().play(); if (prev) now.crossFadeFrom(prev, 0.12, false); }
    this.state = next;
    this.stateTime = 0;
    this.roll = 0;
    return true;
  }

  /**
   * @param lateral tốc độ trượt ngang (m/s), dùng để nghiêng người khi đổi làn
   * @param jumpU  tiến độ cú nhảy 0..1 · slideU tiến độ cú lăn 0..1
   */
  update(dt: number, speed: number, lateral: number, jumpU: number, slideU: number): void {
    this.time += dt;
    this.stateTime += dt;
    this.mixer?.update(dt);
    this.tilt = damp(this.tilt, Math.max(-0.42, Math.min(0.42, -lateral * 0.035)), 16, dt);
    this.root.rotation.z = this.tilt;
    this.root.rotation.y = -this.tilt * -0.9;
    if (this.state === 'hit' && this.stateTime > 0.45) this.set('run');
    if (this.mixer) return;

    const p = this.target;
    const t = this.time;
    p.squash = 1; p.twist = 0; p.bob = 0; p.armZ = 0.12; p.head = 0;
    this.stride += dt * speed * 1.06;
    const s = Math.sin(this.stride), c = Math.cos(this.stride);
    let rate = 18;

    switch (this.state) {
      case 'run':
        p.lean = -0.2; p.twist = s * 0.14; p.bob = Math.abs(c) * 0.11;
        p.legL = s * 0.95; p.legR = -s * 0.95;
        p.kneeL = -Math.max(0, -c) * 1.25 - 0.15; p.kneeR = -Math.max(0, c) * 1.25 - 0.15;
        p.armLx = -s * 0.95; p.armRx = s * 0.95; p.head = 0.12;
        rate = 40;
        break;
      case 'jump': {
        const up = 1 - jumpU * 2; // 1 → -1
        p.lean = -0.12; p.bob = 0; p.squash = 1.05;
        p.legL = 0.95; p.legR = -0.55; p.kneeL = -1.25; p.kneeR = -0.75;
        p.armLx = 2.3 + up * 0.35; p.armRx = 2.3 + up * 0.35; p.armZ = 0.55; p.head = up * 0.15;
        break;
      }
      case 'slide':
        p.lean = -0.95; p.squash = 0.86; p.bob = -0.1;
        p.legL = 1.75; p.legR = 1.75; p.kneeL = -2.0; p.kneeR = -2.0;
        p.armLx = 0.9; p.armRx = 0.9; p.armZ = -0.1; p.head = -0.55;
        rate = 26;
        break;
      case 'hit':
        p.lean = 0.28 + Math.sin(t * 26) * 0.08; p.twist = Math.sin(t * 20) * 0.3;
        p.legL = s * 0.6; p.legR = -s * 0.6; p.kneeL = -0.5; p.kneeR = -0.5;
        p.armLx = 1.6 + Math.sin(t * 22) * 0.7; p.armRx = 1.6 - Math.sin(t * 22) * 0.7; p.armZ = 0.7; p.head = 0.3;
        break;
      case 'dead': // ngồi bệt xuống tuyết, choáng váng
        p.lean = 0.16; p.bob = -0.4;
        p.legL = 1.42; p.legR = 1.3; p.kneeL = -0.12; p.kneeR = -0.2;
        p.armLx = 0.35; p.armRx = 0.35; p.armZ = 0.5;
        p.head = -0.1 + Math.sin(t * 3.1) * 0.1; p.twist = Math.sin(t * 2.3) * 0.12;
        rate = 12;
        break;
      case 'cheer': {
        const hop = Math.abs(Math.sin(t * 5));
        p.lean = 0.06; p.bob = hop * 0.22; p.squash = 0.96 + hop * 0.06;
        p.legL = 0.1; p.legR = -0.1; p.kneeL = -hop * 0.5; p.kneeR = -hop * 0.5;
        p.armLx = 2.75 + Math.sin(t * 10) * 0.2; p.armRx = 2.75 - Math.sin(t * 10) * 0.2; p.armZ = 0.5; p.head = 0.12;
        break;
      }
      default:
        p.lean = 0; p.bob = Math.sin(t * 2.4) * 0.015; p.squash = 1 + Math.sin(t * 2.4) * 0.012;
        p.legL = 0; p.legR = 0; p.kneeL = 0; p.kneeR = 0;
        p.armLx = -0.1; p.armRx = -0.1; p.armZ = 0.22 + Math.sin(t * 2.4) * 0.03;
        rate = 8;
    }

    const q = this.pose;
    const k = 1 - Math.exp(-rate * dt);
    for (const j of JOINTS) q[j] += (p[j] - q[j]) * k;

    // Lăn trọn một vòng về phía trước trong lúc trượt
    this.roll = this.state === 'slide' ? -Math.PI * 2 * Math.min(1, slideU * 1.12) : 0;
    const tuck = this.state === 'slide' ? Math.min(1, Math.min(slideU, 1 - slideU) * 6) : 0;
    this.spin.position.y = 0.62 - tuck * 0.12;
    this.spin.rotation.x = this.roll;
    this.hips.position.set(0, HIP_Y - 0.62 + q.bob - tuck * 0.2, tuck * 0.1);
    this.hips.scale.set(2 - q.squash, q.squash, 2 - q.squash);
    this.torso.rotation.set(q.lean, q.twist, 0);
    this.head.rotation.set(q.head - q.lean * 0.5, -q.twist * 0.8, 0);
    this.armL.rotation.set(q.armLx, 0, -q.armZ);
    this.armR.rotation.set(q.armRx, 0, q.armZ);
    this.legL.rotation.x = q.legL;
    this.legR.rotation.x = q.legR;
    this.kneeL.rotation.x = q.kneeL;
    this.kneeR.rotation.x = q.kneeR;

    // Chóp mũ đung đưa theo quán tính (lò xo tắt dần)
    const pull = (this.state === 'jump' ? -0.6 + jumpU : Math.abs(c) * 0.3) - this.tilt * 0.3;
    const h = Math.min(dt, 0.033);
    this.hatVel += ((pull - this.hatSwing) * 120 - this.hatVel * 11) * h;
    this.hatSwing += this.hatVel * h;
    this.hat.rotation.set(this.hatSwing * 0.9, 0.5, this.tilt * 1.6 - 0.28);
  }

  /** Nháy khi đang bất tử sau va chạm. */
  setFlash(on: boolean): void { santaFlash.value = on ? 0.55 : 0; }
}
