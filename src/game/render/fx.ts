import { BufferAttribute, BufferGeometry, CircleGeometry, DynamicDrawUsage, Mesh, Points, ShaderMaterial } from 'three';
import { uniforms } from './shader.ts';

/** Tuyết rơi: vị trí tính hoàn toàn trong shader, CPU không đụng tới hạt nào. */
export class Snow {
  readonly points: Points;
  readonly uDist = { value: 0 };
  readonly uScale = { value: 1 };
  private max: number;

  constructor(max: number) {
    this.max = max;
    const X = 16, Y = 12, Z = 26;
    const p = new Float32Array(max * 3), s = new Float32Array(max);
    for (let i = 0; i < max; i++) {
      p.set([Math.random() * X, Math.random() * Y, Math.random() * Z], i * 3);
      s[i] = Math.random();
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setAttribute('aSeed', new BufferAttribute(s, 1));
    this.points = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: uniforms.uTime, uDist: this.uDist, uScale: this.uScale },
      vertexShader: /* glsl */ `
        uniform float uTime, uDist, uScale; attribute float aSeed; varying float vA;
        void main() {
          vec3 b = vec3(${X.toFixed(1)}, ${Y.toFixed(1)}, ${Z.toFixed(1)});
          vec3 p = position;
          p.x += sin(uTime * (0.5 + aSeed) + aSeed * 40.0) * 0.6;
          p.y -= uTime * (1.3 + aSeed * 1.2);
          p.z += uDist;
          p = mod(p, b) - vec3(b.x * 0.5, 0.0, b.z - 5.0);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(uScale * (0.05 + aSeed * 0.06) / -mv.z, 26.0);
          vA = smoothstep(1.2, 3.5, -mv.z) * (0.55 + aSeed * 0.4);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, vA * smoothstep(0.5, 0.2, length(gl_PointCoord - 0.5))); }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
  }

  setDensity(k: number): void { this.points.geometry.setDrawRange(0, Math.round(this.max * k)); }
}

const COUNT = 320;

/**
 * Hạt bắn khi nhặt kẹo / va chạm / bụi tuyết dưới chân.
 * Bộ đệm vòng cố định; mỗi hạt ghi đúng một lần lúc sinh ra, quỹ đạo do GPU tính.
 */
export class Particles {
  readonly points: Points;
  readonly uScale = { value: 1 };
  private head = 0;
  private pos = new BufferAttribute(new Float32Array(COUNT * 3), 3);
  /** xyz + thời điểm sinh */
  private vel = new BufferAttribute(new Float32Array(COUNT * 4), 4);
  /** rgb + cỡ hạt */
  private col = new BufferAttribute(new Float32Array(COUNT * 4), 4);

  constructor() {
    for (const a of [this.pos, this.vel, this.col]) a.setUsage(DynamicDrawUsage);
    for (let i = 0; i < COUNT; i++) this.vel.setW(i, -100);
    const g = new BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('aVel', this.vel);
    g.setAttribute('aCol', this.col);
    this.points = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: uniforms.uTime, uScale: this.uScale },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale; attribute vec4 aVel, aCol; varying vec4 vC;
        void main() {
          float t = uTime - aVel.w; float life = clamp(t / 0.65, 0.0, 1.0);
          vec3 p = (modelMatrix * vec4(position, 1.0)).xyz + aVel.xyz * t + vec3(0.0, -5.5, 0.0) * t * t;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = life >= 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
          gl_PointSize = min(uScale * aCol.a * (1.0 - life) / -mv.z, 60.0);
          vC = vec4(aCol.rgb, 1.0 - life * life);
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vC;
        void main() { gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.5, 0.32, length(gl_PointCoord - 0.5))); }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 21;
  }

  burst(n: number, x: number, y: number, z: number, r: number, g: number, b: number, spread: number, size: number, forward: number): void {
    const now = uniforms.uTime.value;
    for (let i = 0; i < n; i++) {
      const k = this.head;
      this.head = (this.head + 1) % COUNT;
      this.pos.setXYZ(k, x, y, z);
      this.vel.setXYZW(k, (Math.random() - 0.5) * spread, Math.random() * spread * 0.6 + 0.6, -forward + (Math.random() - 0.5) * spread * 0.5, now);
      const w = Math.random() * 0.35; // pha trắng ngẫu nhiên cho lấp lánh
      this.col.setXYZW(k, r + (1 - r) * w, g + (1 - g) * w, b + (1 - b) * w, size * (0.6 + Math.random() * 0.6));
    }
    this.pos.needsUpdate = this.vel.needsUpdate = this.col.needsUpdate = true;
  }
}

/** Bóng giả dưới chân Santa: một hình tròn mờ, rẻ hơn shadow map rất nhiều. */
export function blobShadow(): Mesh {
  const m = new Mesh(new CircleGeometry(0.75, 20).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz / 0.75; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vP; void main() { gl_FragColor = vec4(0.10, 0.18, 0.42, 0.42 * smoothstep(1.0, 0.25, length(vP))); }',
  }));
  m.position.y = 0.03;
  m.renderOrder = 5;
  return m;
}
