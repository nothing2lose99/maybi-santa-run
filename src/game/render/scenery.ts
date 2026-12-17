import { BackSide, BufferAttribute, BufferGeometry, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry } from 'three';
import { GAME_CONFIG } from '../../../shared/game.config.ts';
import { createRng, type Rng } from '../../../shared/rng.ts';
import { ball, block, box, cone, cyl, flat, Geo, ico, plane, ring } from './geo.ts';
import { sceneMaterial, uniforms } from './shader.ts';

const SEGMENT_LEN = 34;
/** 1 đoạn sau camera + 3 đoạn phía trước (sương mù che kín từ ~92 m). */
const TILES = 4;
const VARIANTS = 4;
const LW = GAME_CONFIG.lanes.width;
const ROAD_HALF = LW * 1.5 + 0.15;
const SNOW = '#eef6ff', SNOW_SIDE = '#c3d9f5', ROAD = ['#93b9e8', '#b3d0f1', '#93b9e8'], GROOVE = '#6590d2';
const BULBS = ['#ff4d5a', '#ffd34d', '#4de08a', '#5ab8ff'];

function pine(rng: Rng, lights: boolean): BufferGeometry {
  const g = new Geo().add(cyl(0.16, 0.22, 0.7, 6), '#6e4a33', { p: [0, 0.3, 0] });
  const green = rng() < 0.5 ? '#1f7a5c' : '#27896a';
  for (let i = 0; i < 3; i++) {
    const r = 1.35 - i * 0.36, y = 1.15 + i * 0.92;
    g.add(flat(cone(r, 1.45, 8)), green, { p: [0, y, 0], r: [0, i * 0.5, 0], shade: [0.62, 1.12] });
    g.add(flat(cone(r * 0.7, 0.8, 8)), SNOW, { p: [0, y + 0.36, 0], r: [0, i * 0.5, 0], shade: [0.9, 1.04] });
    if (!lights) continue;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + i;
      g.add(ico(0.1, 0), BULBS[(k + i) % 4], { p: [Math.cos(a) * r * 0.86, y - 0.52, Math.sin(a) * r * 0.86], glow: 1 });
    }
  }
  if (lights) g.add(flat(ico(0.26, 0)), '#ffd34d', { p: [0, 3.95, 0], glow: 1 });
  return g.build();
}

/** Nhà gỗ, mặt tiền hướng +X. */
function house(rng: Rng, i: number): BufferGeometry {
  const wall = ['#a8563c', '#8a5a44', '#b5714a', '#6f5a7e'][i % 4];
  const w = 4.2 + rng() * 0.9, h = 2.5 + rng() * 0.5, d = 4.0;
  const g = new Geo()
    .add(block(d, h, w), wall, { p: [0, h / 2, 0], shade: [0.74, 1.05] })
    .add(block(d + 0.12, 0.35, w + 0.12), '#7d8296', { p: [0, 0.17, 0] });
  for (const z of [-w / 2, w / 2]) g.add(block(d + 0.06, h, 0.2), '#5d3b2a', { p: [0, h / 2, z] });

  // Đầu hồi + mái phủ tuyết
  const a = w / 2, t = 1.7, x = d / 2;
  const gable = new BufferGeometry();
  gable.setAttribute('position', new BufferAttribute(new Float32Array([x, 0, a, x, 0, -a, x, t, 0, -x, 0, -a, -x, 0, a, -x, t, 0]), 3));
  gable.computeVertexNormals();
  g.add(gable, wall, { p: [0, h, 0] });
  const slope = Math.atan2(t, a), len = Math.hypot(t, a) + 0.5;
  for (const s of [-1, 1]) {
    g.add(block(d + 0.8, 0.12, len), '#5d3b2a', { p: [0, h + t / 2 - 0.02, (s * a) / 2], r: [s * slope, 0, 0] });
    g.add(box(d + 0.95, 0.3, len + 0.05, 0.14), SNOW, { p: [0, h + t / 2 + 0.2, (s * a) / 2], r: [s * slope, 0, 0], shade: [0.9, 1.03] });
  }
  g.add(block(0.6, 1.5, 0.6), '#93523f', { p: [-0.6, h + 1.5, 1.0] }).add(block(0.78, 0.2, 0.78), SNOW, { p: [-0.6, h + 2.3, 1.0] });

  // Cửa sổ sáng đèn, cửa ra vào, vòng nguyệt quế
  for (const z of [-w * 0.3, w * 0.3]) {
    g.add(block(0.1, 1.06, 1.0), '#fff3dc', { p: [x + 0.02, h * 0.56, z] })
      .add(block(0.1, 0.86, 0.8), '#ffcf5c', { p: [x + 0.06, h * 0.56, z], glow: 1 })
      .add(block(0.12, 0.86, 0.07), '#7a4c2c', { p: [x + 0.08, h * 0.56, z] })
      .add(block(0.12, 0.07, 0.8), '#7a4c2c', { p: [x + 0.08, h * 0.56, z] })
      .add(block(0.34, 0.13, 1.16), SNOW, { p: [x + 0.1, h * 0.56 - 0.56, z] });
  }
  g.add(block(0.12, 1.65, 0.85), '#7c2230', { p: [x + 0.03, 0.95, 0] })
    .add(ring(0.24, 0.085, 12, 6), '#2f9e5b', { p: [x + 0.14, 1.3, 0], r: [0, Math.PI / 2, 0] })
    .add(ball(0.07, 6, 5), '#ff4d5a', { p: [x + 0.2, 1.08, 0], glow: 0.8 });
  // Cửa sổ hông: phía người chơi nhìn thấy khi chạy tới
  for (const sz of [-1, 1]) {
    g.add(block(0.95, 0.95, 0.08), '#fff3dc', { p: [0.35, h * 0.55, sz * (w / 2 + 0.11)] })
      .add(block(0.75, 0.75, 0.08), '#ffcf5c', { p: [0.35, h * 0.55, sz * (w / 2 + 0.14)], glow: 1 })
      .add(block(0.07, 0.75, 0.08), '#7a4c2c', { p: [0.35, h * 0.55, sz * (w / 2 + 0.16)] })
      .add(block(1.1, 0.12, 0.28), SNOW, { p: [0.35, h * 0.55 - 0.5, sz * (w / 2 + 0.16)] });
  }
  for (let k = 0; k <= 8; k++) {
    const u = k / 8 - 0.5;
    g.add(ico(0.09, 0), BULBS[k % 4], { p: [x + 0.48, h + t * (1 - Math.abs(u) * 2) - 0.12, u * (w + 0.5)], glow: 1 });
  }
  return g.build();
}

function lamp(): BufferGeometry {
  return new Geo()
    .add(cyl(0.07, 0.1, 3.3, 8), '#39405e', { p: [0, 1.65, 0] })
    .add(cyl(0.2, 0.26, 0.3, 8), '#39405e', { p: [0, 0.15, 0] })
    .add(cyl(0.26, 0.17, 0.55, 6), '#ffdf85', { p: [0, 3.55, 0], glow: 1 })
    .add(cone(0.38, 0.3, 6), '#39405e', { p: [0, 3.95, 0] })
    .add(ball(0.26, 8, 6), SNOW, { p: [0, 4.06, 0], s: [1.1, 0.45, 1.1] })
    .add(ring(0.17, 0.055, 10, 6), '#2f9e5b', { p: [0, 2.85, 0.1] })
    .add(ball(0.07, 6, 5), '#ff4d5a', { p: [0, 2.68, 0.15], glow: 0.7 })
    .build();
}

function giftPile(rng: Rng): BufferGeometry {
  const g = new Geo();
  const colors = [['#d8232f', '#ffd34d'], ['#2f9e5b', '#ffffff'], ['#3d78d8', '#ffd34d']];
  for (let i = 0; i < 3; i++) {
    const s = 0.55 + rng() * 0.35, [c, r] = colors[i], x = (i - 1) * 0.75, y = s / 2, z = (i % 2) * 0.4;
    g.add(block(s, s, s), c, { p: [x, y, z], shade: [0.75, 1.05] })
      .add(block(s + 0.03, s + 0.03, 0.13), r, { p: [x, y, z] })
      .add(block(0.13, s + 0.03, s + 0.03), r, { p: [x, y, z] })
      .add(ball(0.11, 6, 5), r, { p: [x - 0.1, s + 0.07, z], s: [1.3, 0.8, 0.8] })
      .add(ball(0.11, 6, 5), r, { p: [x + 0.1, s + 0.07, z], s: [1.3, 0.8, 0.8] });
  }
  return g.build();
}

/** Dây đèn màu vắt ngang đường. */
function garland(): BufferGeometry {
  const g = new Geo();
  const X = ROAD_HALF + 1.1, H = 6.0, SAG = 1.0, N = 16;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) g.add(cyl(0.14, 0.14, H / 12 + 0.005, 8), i % 2 ? '#e3202c' : '#ffffff', { p: [s * X, (i + 0.5) * (H / 12), 0] });
    g.add(flat(ico(0.36, 0)), '#ffd34d', { p: [s * X, H + 0.25, 0], glow: 1 }).add(ball(0.45, 8, 6), SNOW, { p: [s * X, 0.05, 0], s: [1.2, 0.6, 1.2] });
  }
  const y = (u: number): number => H - SAG * 4 * u * (1 - u);
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N, x0 = (u0 * 2 - 1) * X, x1 = (u1 * 2 - 1) * X;
    g.add(cyl(0.025, 0.025, Math.hypot(x1 - x0, y(u1) - y(u0)), 4), '#2c4a52', {
      p: [(x0 + x1) / 2, (y(u0) + y(u1)) / 2, 0], r: [0, 0, Math.atan2(y(u1) - y(u0), x1 - x0) + Math.PI / 2],
    });
    if (i > 0) g.add(ico(0.15, 0), BULBS[i % 4], { p: [x0, y(u0) - 0.16, 0], s: [0.9, 1.3, 0.9], glow: 1 });
  }
  return g.build();
}

/** Một đoạn làng, gộp toàn bộ thành một mesh. z từ 0 tới -SEGMENT_LEN. */
function segment(variant: number): BufferGeometry {
  const rng = createRng(1000 + variant * 77);
  const g = new Geo();
  const L = SEGMENT_LEN, mid = -L / 2, div = 12;

  // Ba làn màu so le + rãnh phân cách
  for (let i = 0; i < 3; i++) g.add(plane(LW + (i === 1 ? 0 : 0.3), L, 1, div), ROAD[i], { p: [(i - 1) * (LW + 0.15), 0, mid] });
  for (const x of [-LW / 2, LW / 2]) {
    g.add(plane(0.22, L, 1, div), GROOVE, { p: [x, 0.012, mid] });
    g.add(plane(0.08, L, 1, div), SNOW, { p: [x + 0.13, 0.018, mid], glow: 0.3 });
  }
  // Vệt trượt trên tuyết: cho cảm giác tốc độ
  for (let i = 0; i < 18; i++) {
    const x = ((i % 3) - 1) * LW + (rng() - 0.5) * 1.3;
    g.add(plane(0.07 + rng() * 0.08, 0.9 + rng() * 1.5), rng() < 0.5 ? '#c9dff7' : '#86acdf', { p: [x, 0.014, -2.5 - rng() * (L - 5)] });
  }

  for (const s of [-1, 1]) {
    // Nền tuyết dốc lên. Độ gợn tuần hoàn theo L nên mép hai đoạn luôn khớp nhau.
    const ground = new PlaneGeometry(26, L, 5, div).rotateX(-Math.PI / 2) as BufferGeometry;
    const pos = ground.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const far = (pos.getX(i) * s + 13) / 26;
      pos.setY(i, 0.12 + far * far * 4.2 + Math.sin((pos.getZ(i) / L) * Math.PI * 2) * 0.35 * far);
    }
    ground.computeVertexNormals();
    g.add(ground, SNOW_SIDE, { p: [s * (ROAD_HALF + 13), 0, mid] });
    for (let z = 0.8; z < L; z += 1.7) {
      g.add(ball(0.55 + rng() * 0.22, 8, 5), SNOW, { p: [s * (ROAD_HALF + 0.3 + rng() * 0.15), 0.04, -z], s: [0.85, 0.72, 1.55], shade: [0.82, 1.03] });
    }

    // Nhà và cây so le hai bên
    const face = s < 0 ? 0 : Math.PI;
    const z0 = s < 0 ? 7 : 11;
    g.put(house(rng, variant + (s < 0 ? 0 : 2)), { p: [s * (ROAD_HALF + 5.4), 0.2, -z0 - rng() * 2], r: [0, face + (rng() - 0.5) * 0.12, 0] });
    g.put(house(rng, variant + 1), { p: [s * (ROAD_HALF + 6.2), 0.3, -z0 - 14 - rng() * 2], r: [0, face + (rng() - 0.5) * 0.12, 0], s: 0.95 });
    [1.5, 5.6, 12.5, 19.5, 27, 32].forEach((z, i) => {
      const near = i % 2 === 0;
      g.put(pine(rng, near && (i + variant) % 3 === 0), {
        p: [s * (ROAD_HALF + (near ? 2.0 + rng() * 0.6 : 10 + rng() * 5)), near ? 0.1 : 1.0, -((z + (s > 0 ? 4 : 0)) % L)],
        s: near ? 0.8 + rng() * 0.3 : 1.3 + rng() * 0.6,
        r: [0, rng() * 6, 0],
      });
    });
    for (const z of [10, 27]) g.put(lamp(), { p: [s * (ROAD_HALF + 1.15), 0.1, -((z + (s > 0 ? 8 : 0)) % L)] });

    // Hàng rào
    const f0 = s < 0 ? 18 : 6;
    for (let k = 0; k < 5; k++) {
      g.add(block(0.13, 0.85, 0.13), '#8a5a3c', { p: [s * (ROAD_HALF + 2.5), 0.5, -f0 - k * 0.95] });
      if (k < 4) for (const y of [0.45, 0.75]) g.add(block(0.07, 0.11, 0.95), '#9a6a48', { p: [s * (ROAD_HALF + 2.5), y, -f0 - k * 0.95 - 0.47] });
    }
  }

  const giftSide = variant % 2 ? 1 : -1;
  g.put(giftPile(rng), { p: [giftSide * (ROAD_HALF + 1.9), 0.2, -23.5], r: [0, giftSide * -0.8, 0] });
  if (variant % 2 === 0) g.put(garland(), { p: [0, 0, -30] });
  return g.build();
}

function createSky(): Mesh {
  const mat = new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: { uFogColor: uniforms.uFogColor },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uFogColor; varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir); float h = d.y;
        vec3 c = mix(uFogColor, vec3(0.30, 0.47, 0.86), smoothstep(-0.06, 0.16, h));
        c = mix(c, vec3(0.10, 0.16, 0.46), smoothstep(0.10, 0.55, h));
        // dãy núi xa
        float a = d.x / max(0.2, abs(d.z));
        float m1 = 0.035 + 0.030 * sin(a * 5.0 + 1.0) + 0.016 * sin(a * 13.0) + 0.008 * sin(a * 31.0);
        c = mix(c, vec3(0.46, 0.62, 0.90), step(h, m1) * 0.75);
        c = mix(c, uFogColor, smoothstep(0.03, -0.05, h));
        // trăng
        float md = distance(d, normalize(vec3(0.17, 0.25, -1.0)));
        c += vec3(0.95, 0.85, 0.65) * 0.35 * smoothstep(0.34, 0.0, md);
        c = mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.072, 0.066, md));
        // sao
        vec2 g = vec2(a, h) * 42.0; vec2 id = floor(g); float r = hash(id);
        vec2 o = (vec2(hash(id + 3.0), hash(id + 7.0)) - 0.5) * 0.5;
        float star = step(0.93, r) * smoothstep(0.16, 0.0, length(fract(g) - 0.5 + o));
        c += star * smoothstep(0.12, 0.35, h) * step(0.075, md) * 0.9;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new Mesh(new SphereGeometry(10, 24, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = 4; // sau vật thể đặc: chỉ tô những điểm ảnh chưa bị che
  return m;
}

/** Đường làng vô tận: mỗi khung hình chỉ đổi position.z của vài mesh. */
export class Scenery {
  readonly root = new Group();
  readonly sky = createSky();
  private tiles: Mesh[] = [];
  private geos: BufferGeometry[];

  constructor() {
    const mat = sceneMaterial();
    this.geos = Array.from({ length: VARIANTS }, (_, i) => segment(i));
    for (let i = 0; i < TILES; i++) {
      const m = new Mesh(this.geos[i % VARIANTS], mat);
      m.frustumCulled = false;
      this.tiles.push(m);
      this.root.add(m);
    }
  }

  update(dist: number): void {
    const first = Math.max(0, Math.floor(dist / SEGMENT_LEN)) - 1 + TILES; // cộng TILES để chỉ số luôn dương
    for (let i = 0; i < TILES; i++) {
      const idx = first + i;
      const tile = this.tiles[idx % TILES];
      tile.position.z = dist - (idx - TILES) * SEGMENT_LEN;
      tile.geometry = this.geos[idx % VARIANTS];
    }
  }
}
