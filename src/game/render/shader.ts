import { Color, ShaderMaterial, Vector2, Vector3 } from 'three';

/**
 * Một shader duy nhất cho cả cảnh, viết tay để rẻ trên GPU di động:
 * - ánh sáng tính theo ĐỈNH cho cảnh nền, theo điểm ảnh chỉ cho Santa (có viền sáng cho nổi bật);
 * - thế giới uốn cong nhẹ về phía xa, che việc vật thể xuất hiện ở chân trời;
 * - sương mù trộn vào màu chân trời, không cần shadow map hay post-processing.
 */
export const uniforms = {
  uTime: { value: 0 },
  uCurve: { value: new Vector2(0, -0.0011) },
  uFog: { value: new Vector2(34, 92) },
  uFogColor: { value: new Color().setStyle('#8fb6ea', '') },
  uSun: { value: new Vector3(0.45, 0.8, 0.55).normalize() },
  uLight: { value: new Vector3(1.08, 1.05, 1.02) },
  uShade: { value: new Vector3(0.52, 0.6, 0.86) },
};

const VERT = /* glsl */ `
uniform float uTime; uniform vec2 uCurve; uniform vec2 uFog; uniform vec3 uSun; uniform vec3 uLight; uniform vec3 uShade;
attribute vec4 aColor; // rgb + độ tự phát sáng
#ifdef SPIN
attribute float aPhase; attribute vec3 aTint;
#endif
#ifdef TEXTURED
varying vec2 vUv;
#endif
varying vec3 vColor; varying float vFog;
#ifdef RIM
varying vec3 vN; varying vec3 vView; varying float vGlow;
#endif
void main() {
  vec3 p = position; vec3 n = normal; vec3 col = aColor.rgb;
  #ifdef SPIN
    float a = uTime * SPIN + aPhase; float c = cos(a), s = sin(a);
    p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz;
    p.y += sin(uTime * 3.2 + aPhase) * 0.07;
    col = mix(col, aTint, step(0.99, 1.0 - col.g) * step(0.5, col.r)); // phần đỏ thuần (1,0,0) nhận màu của từng viên
  #endif
  #ifdef USE_INSTANCING
    mat4 m = modelMatrix * instanceMatrix;
  #else
    mat4 m = modelMatrix;
  #endif
  vec4 w = m * vec4(p, 1.0);
  n = normalize(mat3(m) * n);
  float z = max(0.0, -w.z);
  w.xy += uCurve * z * z;
  vFog = smoothstep(uFog.x, uFog.y, z);
  float d = dot(n, uSun) * 0.5 + 0.5;
  vec3 light = mix(uShade, uLight, d * d * (3.0 - 2.0 * d)) + vec3(0.05, 0.07, 0.10) * max(n.y, 0.0);
  #ifdef RIM
    vN = n; vView = cameraPosition - w.xyz; vColor = col; vGlow = aColor.a;
  #else
    vColor = col * mix(light, vec3(1.0), aColor.a);
  #endif
  #ifdef TEXTURED
    vUv = uv;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
uniform vec3 uFogColor;
varying vec3 vColor; varying float vFog;
#ifdef TEXTURED
uniform sampler2D uMap; varying vec2 vUv;
#endif
#ifdef RIM
uniform vec3 uSun; uniform vec3 uLight; uniform vec3 uShade; uniform float uFlash;
varying vec3 vN; varying vec3 vView; varying float vGlow;
#endif
void main() {
  vec3 c = vColor;
  #ifdef TEXTURED
    c *= texture2D(uMap, vUv).rgb;
  #endif
  #ifdef RIM
    vec3 n = normalize(vN); vec3 v = normalize(vView);
    float d = dot(n, uSun) * 0.5 + 0.5;
    vec3 light = mix(uShade, uLight, smoothstep(0.1, 0.9, d));
    c *= mix(light, vec3(1.0), vGlow);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    c += vec3(0.55, 0.75, 1.0) * rim * (0.25 + 0.45 * max(n.y, 0.0));
    vec3 h = normalize(uSun + v);
    c += vec3(0.16) * pow(max(dot(n, h), 0.0), 24.0);
    c = mix(c, vec3(1.0), uFlash);
  #endif
  gl_FragColor = vec4(mix(c, uFogColor, vFog), 1.0);
}`;

/** uniform riêng của Santa: nháy trắng khi va chạm. */
export const santaFlash = { value: 0 };

export function sceneMaterial(opts: { rim?: boolean; spin?: number; map?: { value: unknown } } = {}): ShaderMaterial {
  const defines: Record<string, string | number> = {};
  if (opts.rim) defines.RIM = 1;
  if (opts.spin) defines.SPIN = opts.spin.toFixed(2);
  if (opts.map) defines.TEXTURED = 1;
  return new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, defines,
    uniforms: { ...uniforms, ...(opts.rim ? { uFlash: santaFlash } : {}), ...(opts.map ? { uMap: opts.map } : {}) },
  });
}
