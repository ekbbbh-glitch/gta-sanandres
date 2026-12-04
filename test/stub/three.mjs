// three.js taklidi: her şey zincirlenebilir, sayıya çevrilince 0 olan bir Proxy.
// Amaç: tarayıcı/GPU olmadan oyun mantığındaki ReferenceError/TypeError hatalarını yakalamak.
export function fake() {
  const store = {};
  const target = function () {};
  const p = new Proxy(target, {
    get(_, k) {
      if (k in store) return store[k];
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then') return undefined;
      if (k === 'isMesh' || k === 'isMeshBasicMaterial') return false;
      return (store[k] = fake());
    },
    set(_, k, v) { store[k] = v; return true; },
    apply() { return fake(); },
    construct() { return fake(); },
  });
  return p;
}
export const ACESFilmicToneMapping = fake();
export const AdditiveBlending = fake();
export const AmbientLight = fake();
export const BoxGeometry = fake();
export const BufferAttribute = fake();
export const CanvasTexture = fake();
export const CircleGeometry = fake();
export const Color = fake();
export const ConeGeometry = fake();
export const CylinderGeometry = fake();
export const DirectionalLight = fake();
export const DoubleSide = fake();
export const Fog = fake();
export const Group = fake();
export const HemisphereLight = fake();
export const MathUtils = fake();
export const Mesh = fake();
export const MeshBasicMaterial = fake();
export const MeshStandardMaterial = fake();
export const PCFSoftShadowMap = fake();
export const PerspectiveCamera = fake();
export const PlaneGeometry = fake();
export const PointLight = fake();
export const RepeatWrapping = fake();
export const RingGeometry = fake();
export const SRGBColorSpace = fake();
export const Scene = fake();
export const SphereGeometry = fake();
export const SpotLight = fake();
export const TorusGeometry = fake();
export const WebGLRenderer = fake();
