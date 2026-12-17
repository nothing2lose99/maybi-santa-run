import {
  BufferAttribute, CanvasTexture, CircleGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4,
  type BufferGeometry, type ShaderMaterial,
} from 'three';
import { ASSETS } from '../../config/assets.config.ts';
import { laneX } from '../../../shared/sim/run-sim.ts';
import type { Badge, Candy, Obstacle } from '../../../shared/sim/spawner.ts';
import { ball, box, cone, cyl, flat, Geo, ico, ring, type V3 } from './geo.ts';
import { loadPropGeometry } from './glb.ts';
import { sceneMaterial } from './shader.ts';

const SNOW = '#f4f9ff', WOOD = '#b0713a', WOOD_D = '#8a5226', IRON = '#5b5f70', RED = '#e3202c', WHITE = '#ffffff';

function crate(): BufferGeometry {
  const g = new Geo().add(box(1.72, 1.72, 1.5, 0.05), WOOD, { p: [0, 0.9, 0], shade: [0.72, 1.06] });
  for (const y of [0.17, 1.63]) g.add(box(1.84, 0.24, 1.62, 0.03), WOOD_D, { p: [0, y, 0], shade: [0.85, 1.1] });
  for (const x of [-0.8, 0.8]) g.add(box(0.24, 1.5, 1.62, 0.03), WOOD_D, { p: [x, 0.9, 0], shade: [0.8, 1.1] });
  g.add(box(0.22, 1.75, 0.08, 0.02), WOOD_D, { p: [0, 0.9, 0.77], r: [0, 0, -0.83] });
  for (const x of [-0.42, 0, 0.42]) g.add(box(0.025, 1.3, 0.02, 0.005), '#7a4820', { p: [x, 0.9, 0.755] });
  for (const x of [-0.8, 0.8]) for (const y of [0.17, 1.63]) g.add(box(0.34, 0.32, 0.06, 0.02), IRON, { p: [x * 0.97, y, 0.82] });
  return g
    .add(box(1.94, 0.2, 1.7, 0.1, 2), SNOW, { p: [0, 1.84, 0] })
    .add(ball(0.26, 8, 6), SNOW, { p: [0.6, 1.74, 0.8], s: [1.2, 0.7, 0.4] })
    .add(ball(0.2, 8, 6), SNOW, { p: [-0.35, 1.76, 0.82], s: [1.4, 0.8, 0.4] })
    .build();
}

function snowman(): BufferGeometry {
  const coal = '#2b2b38';
  const g = new Geo()
    .add(ball(0.78, 16, 12), SNOW, { p: [0, 0.6, 0], s: [1, 0.9, 1], shade: [0.74, 1.02] })
    .add(ball(0.54, 16, 12), SNOW, { p: [0, 1.4, 0], shade: [0.82, 1.02] })
    .add(ball(0.4, 16, 12), SNOW, { p: [0, 2.02, 0], shade: [0.88, 1.02] })
    .add(cone(0.085, 0.42, 8), '#ff8a1f', { p: [0, 2.0, 0.55], r: [Math.PI / 2, 0, 0], glow: 0.3 })
    .add(ring(0.4, 0.1, 18, 7), RED, { p: [0, 1.72, 0], r: [Math.PI / 2, 0, 0] })
    .add(box(0.2, 0.62, 0.1, 0.03), '#2f9e5b', { p: [0.24, 1.42, 0.5], r: [-0.15, 0, 0.1] })
    .add(cyl(0.52, 0.52, 0.07, 18), coal, { p: [0, 2.34, 0], r: [0, 0, -0.08] })
    .add(cyl(0.34, 0.3, 0.44, 16), coal, { p: [0.02, 2.58, 0], r: [0, 0, -0.08], shade: [0.8, 1.4] })
    .add(cyl(0.325, 0.325, 0.1, 16), RED, { p: [0.01, 2.42, 0], r: [0, 0, -0.08] });
  for (const s of [-1, 1]) {
    g.add(ball(0.055, 8, 6), coal, { p: [s * 0.14, 2.12, 0.36] })
      .add(cyl(0.03, 0.045, 0.75, 5), '#6b4427', { p: [s * 0.78, 1.65, 0], r: [0, 0, -s] })
      .add(cyl(0.02, 0.025, 0.25, 5), '#6b4427', { p: [s * 1.02, 1.92, 0], r: [0, 0, s * -0.2] })
      .add(ball(0.34, 8, 6), SNOW, { p: [s * 0.62, 0.1, 0.25], s: [1, 0.6, 1] });
  }
  for (const x of [-0.14, -0.07, 0, 0.07, 0.14]) g.add(ball(0.028, 6, 5), coal, { p: [x, 1.86 + Math.abs(x) * 0.45, 0.38] });
  for (const [y, z] of [[1.55, 0.53], [1.3, 0.545], [0.85, 0.73]]) g.add(ball(0.058, 8, 6), coal, { p: [0, y, z] });
  return g.build();
}

/** Thanh kẹo gậy ngang tầm ngực: khoảng trống bên dưới cho thấy phải lăn qua. */
function caneBar(): BufferGeometry {
  const g = new Geo();
  // Ghép từng khoanh để sọc có cạnh sắc
  const bar = (len: number, r: number, at: (t: number) => V3, rot: V3): void => {
    const n = Math.round(len / 0.2);
    for (let i = 0; i < n; i++) g.add(cyl(r, r, len / n + 0.002, 12), i % 2 ? RED : WHITE, { p: at((i + 0.5) / n - 0.5), r: rot, glow: 0.22 });
  };
  bar(2.1, 0.17, (t) => [t * 2.1, 1.42, 0], [0, 0, Math.PI / 2]);
  bar(1.8, 0.17, (t) => [t * 1.8, 1.92, 0], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) {
    bar(2.2, 0.12, (t) => [s * 1.02, 1.1 + t * 2.2, 0], [0, 0, 0]);
    g.add(ball(0.2, 10, 8), '#ffc83a', { p: [s * 1.02, 2.28, 0], glow: 0.4 }).add(ball(0.3, 8, 6), SNOW, { p: [s * 1.02, 0.05, 0], s: [1, 0.6, 1] });
  }
  return g
    .add(box(1.95, 0.09, 0.3, 0.04), SNOW, { p: [0, 2.1, 0] })
    .add(ball(0.24, 10, 8), '#2f9e5b', { p: [-0.26, 1.67, 0.2], s: [1.2, 0.75, 0.5], r: [0, 0, 0.35] })
    .add(ball(0.24, 10, 8), '#2f9e5b', { p: [0.26, 1.67, 0.2], s: [1.2, 0.75, 0.5], r: [0, 0, -0.35] })
    .add(ball(0.12, 10, 8), '#ffc83a', { p: [0, 1.67, 0.3], glow: 0.4 })
    .build();
}

function iceBlock(): BufferGeometry {
  const g = new Geo()
    .add(flat(box(1.75, 0.55, 1.0, 0.09)), '#54c8f2', { p: [0, 0.29, 0], shade: [0.78, 1.15], glow: 0.35 })
    .add(flat(ico(0.36, 0)), '#8fe4ff', { p: [-0.5, 0.5, 0.12], s: [1, 0.8, 0.9], r: [0.3, 0.5, 0], glow: 0.4 })
    .add(flat(ico(0.42, 0)), '#73d8fb', { p: [0.15, 0.48, 0], s: [1.1, 0.75, 0.9], r: [0.8, 0.1, 0.4], glow: 0.4 })
    .add(flat(ico(0.3, 0)), '#a6ecff', { p: [0.62, 0.46, 0.15], r: [0.2, 1.1, 0.3], glow: 0.4 })
    .add(box(1.5, 0.08, 0.7, 0.04), SNOW, { p: [0.05, 0.6, -0.1] });
  for (const x of [-0.7, -0.35, 0.05, 0.4, 0.72]) g.add(cone(0.06, 0.26, 5), '#e6fbff', { p: [x, 0.43, 0.52], r: [Math.PI, 0, 0], glow: 0.5 });
  for (const x of [-0.85, 0, 0.85]) g.add(ball(0.22, 8, 5), SNOW, { p: [x, 0.02, 0.45], s: [1.4, 0.6, 0.8] });
  return g.build();
}

/** Viên kẹo gói giấy. Phần màu (1,0,0) được shader thay bằng màu riêng của từng viên. */
function candyGeo(): BufferGeometry {
  const TINT = '#ff0000', STRIPES = 8;
  const g = new Geo();
  for (let i = 0; i < STRIPES; i++) {
    // Mỗi múi cầu một màu để sọc có cạnh sắc
    const wedge = ball(0.27, 3, 8);
    const pos = wedge.getAttribute('position');
    for (let v = 0; v < pos.count; v++) {
      const row = Math.floor(v / 4) / 8;
      const a = ((i + (v % 4) / 3) / STRIPES) * Math.PI * 2;
      const r = 0.27 * Math.sin(row * Math.PI);
      pos.setXYZ(v, -Math.cos(a) * r, 0.27 * Math.cos(row * Math.PI), Math.sin(a) * r);
      wedge.getAttribute('normal').setXYZ(v, pos.getX(v) / 0.27, pos.getY(v) / 0.27, pos.getZ(v) / 0.27);
    }
    g.add(wedge, i % 2 ? TINT : WHITE, { r: [0, 0, Math.PI / 2], glow: 0.45 });
  }
  for (const s of [-1, 1]) {
    g.add(flat(cone(0.2, 0.26, 7)), TINT, { p: [s * 0.38, 0, 0], r: [0, 0, (s * Math.PI) / 2], glow: 0.45 })
      .add(flat(cone(0.215, 0.06, 7)), WHITE, { p: [s * 0.5, 0, 0], r: [0, 0, (s * Math.PI) / 2], glow: 0.45 });
  }
  return g.build();
}
const CANDY_TINTS = [[1.0, 0.18, 0.3], [0.1, 0.78, 0.4], [1.0, 0.56, 0.08]];

/** Huy hiệu bát giác đỏ viền vàng theo ảnh trong brief (trang 10). TODO(MAYBI): thay bằng asset chính thức. */
function badgeBody(): BufferGeometry {
  return new Geo()
    .add(flat(cyl(0.72, 0.72, 0.2, 8)), '#ffc83a', { r: [Math.PI / 2, 0, 0], glow: 0.55 })
    .add(flat(cyl(0.58, 0.62, 0.26, 8)), '#a80f20', { r: [Math.PI / 2, 0, 0], glow: 0.4 })
    .build();
}

/** Hai mặt chữ trước/sau để luôn đọc được khi huy hiệu xoay. */
function badgeFace(): BufferGeometry {
  const g = new CircleGeometry(0.59, 8).toNonIndexed();
  const src = g.getAttribute('position');
  const n = src.count;
  const pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), uv = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = src.getX(i), y = src.getY(i);
    pos.set([x, y, 0.135], i * 3);
    nor.set([0, 0, 1], i * 3);
    uv.set([x / 1.18 + 0.5, y / 1.18 + 0.5], i * 2);
    pos.set([-x, y, -0.135], (n + i) * 3);
    nor.set([0, 0, -1], (n + i) * 3);
    uv.set([x / 1.18 + 0.5, y / 1.18 + 0.5], (n + i) * 2);
  }
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setAttribute('aColor', new BufferAttribute(new Uint8Array(n * 8).fill(255), 4, true));
  return g;
}

function badgeTexture(text: string): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  const bg = x.createRadialGradient(100, 80, 20, 128, 128, 170);
  bg.addColorStop(0, '#d51f35');
  bg.addColorStop(1, '#8b1020');
  x.fillStyle = bg;
  x.fillRect(0, 0, 256, 256);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let size = 84;
  do { x.font = `800 ${size--}px "Baloo 2", Arial, sans-serif`; } while (x.measureText(text).width > 204);
  x.lineWidth = 5;
  x.strokeStyle = '#5c0913';
  x.strokeText(text, 128, 138);
  x.fillStyle = '#ffd874';
  x.fillText(text, 128, 138);
  const t = new CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

const CAP = { B: 28, N: 28, K: 28, I: 32, candy: 96, badge: 3 } as const;
/** Vật đã lùi quá xa sau lưng camera thì bỏ khỏi danh sách vẽ. */
const BEHIND_M = 9;
const m4 = new Matrix4();

/**
 * InstancedMesh "đặc": chỉ những vật đang có trên đường mới được vẽ (count = số vật hiện có).
 * Gỡ một vật = chép vật cuối vào chỗ trống, không cấp phát bộ nhớ.
 */
class Pool {
  readonly mesh: InstancedMesh;
  private ids: Int32Array;
  private dists: Float32Array;
  private extras: InstancedBufferAttribute[] = [];
  private cap: number;

  constructor(geo: BufferGeometry, mat: ShaderMaterial, cap: number) {
    this.cap = cap;
    this.ids = new Int32Array(cap);
    this.dists = new Float32Array(cap);
    this.mesh = new InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    // Bắt đầu với một vật nằm khuất dưới đất để geometry được đẩy lên GPU ngay lúc tải
    this.mesh.setMatrixAt(0, m4.makeTranslation(0, -60, 0));
    this.mesh.count = 1;
  }

  /** Thuộc tính riêng từng vật (màu kẹo, pha xoay) phải di chuyển cùng vật khi dồn chỗ. */
  attach(name: string, size: number): InstancedBufferAttribute {
    const attr = new InstancedBufferAttribute(new Float32Array(this.cap * size), size).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.mesh.geometry.setAttribute(name, attr);
    this.extras.push(attr);
    return attr;
  }
  replaceGeometry(g: BufferGeometry): void {
    for (const [name, attr] of Object.entries(this.mesh.geometry.attributes)) if (this.extras.includes(attr as InstancedBufferAttribute)) g.setAttribute(name, attr);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
  }

  clear(): void { this.mesh.count = 0; }
  /** Trả về ô vừa dùng, hoặc -1 nếu đầy. */
  add(id: number, d: number, m: Matrix4): number {
    const i = this.mesh.count;
    if (i >= this.cap) return -1;
    this.ids[i] = id;
    this.dists[i] = d;
    this.mesh.setMatrixAt(i, m);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.count = i + 1;
    return i;
  }
  move(id: number, m: Matrix4): void {
    const i = this.find(id);
    if (i < 0) return;
    this.mesh.setMatrixAt(i, m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  remove(id: number): void { const i = this.find(id); if (i >= 0) this.removeAt(i); }
  prune(dist: number): void {
    for (let i = this.mesh.count - 1; i >= 0; i--) if (this.dists[i] < dist - BEHIND_M) this.removeAt(i);
  }

  private find(id: number): number {
    for (let i = 0; i < this.mesh.count; i++) if (this.ids[i] === id) return i;
    return -1;
  }
  private removeAt(i: number): void {
    const last = this.mesh.count - 1;
    if (i !== last) {
      this.ids[i] = this.ids[last];
      this.dists[i] = this.dists[last];
      const a = this.mesh.instanceMatrix.array;
      a.copyWithin(i * 16, last * 16, last * 16 + 16);
      for (const e of this.extras) {
        e.array.copyWithin(i * e.itemSize, last * e.itemSize, (last + 1) * e.itemSize);
        e.needsUpdate = true;
      }
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    this.mesh.count = last;
  }
}

interface Flying { pool: Pool | null; id: number; t: number; x: number; z: number; dir: number }

/**
 * Vật cản, kẹo, huy hiệu. Mỗi loại một draw call; ma trận chỉ được ghi lúc sinh ra / lúc nhặt,
 * còn mỗi khung hình chỉ dời `root.position.z`.
 */
export class Props {
  readonly root = new Group();
  private obstacles: Record<Obstacle['type'], Pool>;
  private candy: Pool;
  private candyTint: InstancedBufferAttribute;
  private candyPhase: InstancedBufferAttribute;
  private badge: Pool;
  private badgeFace: Pool;
  private pools: Pool[];
  private flying: Flying[] = Array.from({ length: 4 }, () => ({ pool: null, id: 0, t: -1, x: 0, z: 0, dir: 1 }));

  constructor() {
    const mat = sceneMaterial();
    this.obstacles = { B: new Pool(crate(), mat, CAP.B), N: new Pool(snowman(), mat, CAP.N), K: new Pool(caneBar(), mat, CAP.K), I: new Pool(iceBlock(), mat, CAP.I) };

    this.candy = new Pool(candyGeo(), sceneMaterial({ spin: 2.4 }), CAP.candy);
    this.candyTint = this.candy.attach('aTint', 3);
    this.candyPhase = this.candy.attach('aPhase', 1);

    this.badge = new Pool(badgeBody(), sceneMaterial({ spin: 1.9 }), CAP.badge);
    this.badgeFace = new Pool(badgeFace(), sceneMaterial({ spin: 1.9, map: { value: badgeTexture(ASSETS.badgeText) } }), CAP.badge);
    for (const b of [this.badge, this.badgeFace]) { b.attach('aTint', 3); b.attach('aPhase', 1); }

    this.pools = [...Object.values(this.obstacles), this.candy, this.badge, this.badgeFace];
    this.root.add(...this.pools.map((p) => p.mesh));
  }

  /** Thay các model có khai báo url trong assets.config.ts. */
  async loadCustomModels(): Promise<void> {
    await Promise.all((Object.keys(this.obstacles) as Obstacle['type'][]).map(async (k) => {
      const g = await loadPropGeometry(ASSETS.obstacles[k]);
      if (g) this.obstacles[k].replaceGeometry(g);
    }));
    const candy = await loadPropGeometry(ASSETS.candy);
    if (candy) this.candy.replaceGeometry(candy);
    const badge = await loadPropGeometry(ASSETS.badge);
    if (badge) { this.badge.replaceGeometry(badge); this.badgeFace.mesh.visible = false; }
  }

  reset(): void {
    for (const p of this.pools) p.clear();
    for (const f of this.flying) f.t = -1;
  }

  addObstacle(o: Obstacle): void { this.obstacles[o.type].add(o.id, o.d, m4.makeTranslation(laneX(o.lane), 0, -o.d)); }
  addCandy(c: Candy): void {
    const i = this.candy.add(c.id, c.d, m4.makeTranslation(laneX(c.lane), c.y, -c.d));
    if (i < 0) return;
    const t = CANDY_TINTS[Math.floor(c.id / 3) % 3];
    this.candyTint.setXYZ(i, t[0], t[1], t[2]);
    this.candyPhase.setX(i, c.id * 0.45);
    this.candyTint.needsUpdate = this.candyPhase.needsUpdate = true;
  }
  hideCandy(c: Candy): void { this.candy.remove(c.id); }
  addBadge(b: Badge): void {
    m4.makeTranslation(laneX(b.lane), b.y, -b.d);
    this.badge.add(b.id, b.d, m4);
    this.badgeFace.add(b.id, b.d, m4);
  }
  hideBadge(b: Badge): void { this.badge.remove(b.id); this.badgeFace.remove(b.id); }

  /** Vật cản bị tông sẽ văng ra khỏi đường. */
  knock(o: Obstacle, playerX: number): void {
    const f = this.flying.find((x) => x.t < 0) ?? this.flying[0];
    f.pool = this.obstacles[o.type];
    f.id = o.id;
    f.t = 0;
    f.x = laneX(o.lane);
    f.z = -o.d;
    f.dir = o.lane === 1 ? (playerX >= f.x ? -1 : 1) : o.lane - 1;
  }

  update(dt: number, dist: number): void {
    for (const p of this.pools) p.prune(dist);
    for (const f of this.flying) {
      if (f.t < 0 || !f.pool) continue;
      f.t += dt;
      if (f.t > 0.9) {
        f.t = -1;
        f.pool.remove(f.id);
        continue;
      }
      m4.makeRotationZ(-f.dir * f.t * 5).setPosition(f.x + f.dir * f.t * 9, 7 * f.t - 9 * f.t * f.t + 0.2, f.z - f.t * 12);
      f.pool.move(f.id, m4);
    }
  }
}
