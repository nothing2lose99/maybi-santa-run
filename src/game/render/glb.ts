import { BufferAttribute, Matrix4, Mesh, type BufferGeometry, type MeshStandardMaterial } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ModelAsset } from '../../config/assets.config.ts';
import { uniforms } from './shader.ts';

const baseUrl = new URL(import.meta.env.BASE_URL, document.baseURI);
const resolveUrl = (url: string): string => {
  // Khi nhúng bằng <div>, file nằm cạnh santa-run.js chứ không cạnh trang đang mở.
  const script = document.querySelector<HTMLScriptElement>('script[src*="santa-run.js"]');
  return new URL(url, script ? script.src : baseUrl).href;
};

/** GLTFLoader chỉ được tải khi thật sự có model .glb, không làm nặng bundle mặc định. */
export async function loadModel(url: string): Promise<GLTF> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync(resolveUrl(url));
  // Model nhân vật giữ material gốc, chỉ thêm sương mù/uốn cong cho khớp cảnh.
  gltf.scene.traverse((o) => { if (o instanceof Mesh) { o.frustumCulled = false; patchMaterial(o.material as MeshStandardMaterial); } });
  return gltf;
}

function patchMaterial(m: MeshStandardMaterial): void {
  m.onBeforeCompile = (s) => {
    s.uniforms.uCurve = uniforms.uCurve;
    s.vertexShader = 'uniform vec2 uCurve;\n' + s.vertexShader.replace('#include <project_vertex>', `
      vec4 worldP = modelMatrix * vec4(transformed, 1.0);
      float bz = max(0.0, -worldP.z); worldP.xy += uCurve * bz * bz;
      vec4 mvPosition = viewMatrix * worldP;
      gl_Position = projectionMatrix * mvPosition;`);
  };
}

/**
 * Vật cản/kẹo/huy hiệu cần vẽ bằng InstancedMesh: gộp mọi mesh trong file thành một geometry,
 * nướng màu material vào đỉnh. Texture không được dùng ở đây – designer nên tô bằng màu material hoặc vertex color.
 */
export async function loadPropGeometry(a: ModelAsset): Promise<BufferGeometry | null> {
  if (!a.url) return null;
  const gltf = await loadModel(a.url);
  gltf.scene.updateMatrixWorld(true);
  const root = new Matrix4().makeRotationY(a.rotationY).scale({ x: a.scale, y: a.scale, z: a.scale } as never);
  const parts: BufferGeometry[] = [];
  gltf.scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = (o.geometry as BufferGeometry).clone().applyMatrix4(o.matrixWorld).applyMatrix4(root);
    const mat = o.material as MeshStandardMaterial;
    const vc = g.getAttribute('color');
    const n = g.getAttribute('position').count;
    const c = new Uint8Array(n * 4);
    const base = mat.color.clone();
    const tmp = base.clone();
    for (let i = 0; i < n; i++) {
      tmp.copy(base);
      if (vc) tmp.setRGB(tmp.r * vc.getX(i), tmp.g * vc.getY(i), tmp.b * vc.getZ(i));
      tmp.convertLinearToSRGB();
      c[i * 4] = tmp.r * 255; c[i * 4 + 1] = tmp.g * 255; c[i * 4 + 2] = tmp.b * 255;
      c[i * 4 + 3] = Math.min(1, mat.emissive ? Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b) : 0) * 255;
    }
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    g.setAttribute('aColor', new BufferAttribute(c, 4, true));
    parts.push(g);
  });
  return parts.length ? mergeGeometries(parts, false) : null;
}
