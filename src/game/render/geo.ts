import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, PlaneGeometry,
  Quaternion, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];
export interface Put {
  p?: V3; r?: V3; s?: V3 | number;
  /** 0..1: phần tự phát sáng (đèn, cửa sổ, kẹo). */
  glow?: number;
  /** Tô chuyển sắc theo chiều cao: hệ số nhân [đáy, đỉnh]. Giả lập bóng đổ tiếp xúc, không tốn GPU. */
  shade?: [number, number];
  /** Hoặc tự chọn màu cho từng đỉnh (toạ độ cục bộ trước khi biến đổi). */
  paint?: (x: number, y: number, z: number, base: Color) => void;
}

const tmpC = new Color();

/** Gộp nhiều khối nhỏ thành MỘT BufferGeometry (một draw call) với màu nằm ở đỉnh. */
export class Geo {
  private parts: BufferGeometry[] = [];

  add(g: BufferGeometry, color: string, o: Put = {}): this {
    const base = new Color().setStyle(color, '');
    const pos = g.getAttribute('position');
    const n = pos.count;
    let lo = Infinity, hi = -Infinity;
    if (o.shade) for (let i = 0; i < n; i++) { lo = Math.min(lo, pos.getY(i)); hi = Math.max(hi, pos.getY(i)); }
    const c = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      tmpC.copy(base);
      o.paint?.(pos.getX(i), pos.getY(i), pos.getZ(i), tmpC);
      const k = o.shade ? o.shade[0] + (o.shade[1] - o.shade[0]) * ((pos.getY(i) - lo) / (hi - lo || 1)) : 1;
      c[i * 4] = Math.min(255, tmpC.r * k * 255);
      c[i * 4 + 1] = Math.min(255, tmpC.g * k * 255);
      c[i * 4 + 2] = Math.min(255, tmpC.b * k * 255);
      c[i * 4 + 3] = (o.glow ?? 0) * 255;
    }
    const out = g.index ? g : g.clone();
    if (!out.index) out.setIndex(Array.from({ length: n }, (_, i) => i));
    out.deleteAttribute('uv');
    out.setAttribute('aColor', new BufferAttribute(c, 4, true));
    const s = o.s ?? 1;
    out.applyMatrix4(new Matrix4().compose(
      new Vector3(...(o.p ?? [0, 0, 0])),
      new Quaternion().setFromEuler(new Euler(...(o.r ?? [0, 0, 0]))),
      typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s),
    ));
    this.parts.push(out);
    return this;
  }

  /** Gộp một cụm đã dựng sẵn vào vị trí khác. */
  put(g: BufferGeometry, o: Put = {}): this {
    const c = g.clone();
    const s = o.s ?? 1;
    c.applyMatrix4(new Matrix4().compose(
      new Vector3(...(o.p ?? [0, 0, 0])), new Quaternion().setFromEuler(new Euler(...(o.r ?? [0, 0, 0]))),
      typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s),
    ));
    this.parts.push(c);
    return this;
  }

  build(): BufferGeometry {
    const g = mergeGeometries(this.parts, false);
    if (!g) throw new Error('mergeGeometries thất bại');
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
}

/** Hộp cạnh vuông, 12 tam giác: dùng cho chi tiết nhỏ ở xa. */
export const block = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
/** Hộp bo góc, từ 108 tam giác: chỉ dùng cho vật nhìn gần. */
export const box = (w: number, h: number, d: number, r = 0.06, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, r);
export const ball = (r: number, w = 14, h = 10) => new SphereGeometry(r, w, h);
export const ico = (r: number, detail = 1) => new IcosahedronGeometry(r, detail);
export const cone = (r: number, h: number, seg = 8) => new ConeGeometry(r, h, seg, 1);
export const cyl = (top: number, bottom: number, h: number, seg = 10, hSeg = 1) => new CylinderGeometry(top, bottom, h, seg, hSeg);
export const ring = (r: number, tube: number, seg = 18, tubeSeg = 8, arc = Math.PI * 2) => new TorusGeometry(r, tube, tubeSeg, seg, arc);
export const plane = (w: number, d: number, ws = 1, ds = 1) => new PlaneGeometry(w, d, ws, ds).rotateX(-Math.PI / 2) as BufferGeometry;

/** Tách mặt để có cạnh sắc kiểu low-poly. */
export const flat = (g: BufferGeometry): BufferGeometry => {
  const f = g.index ? g.toNonIndexed() : g;
  f.computeVertexNormals();
  return f;
};
