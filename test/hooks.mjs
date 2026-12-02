export async function resolve(specifier, context, next) {
  if (specifier === 'three') return { url: new URL('./stub/three.mjs', import.meta.url).href, shortCircuit: true };
  if (specifier.startsWith('three/addons/')) return { url: new URL('./stub/bgu.mjs', import.meta.url).href, shortCircuit: true };
  return next(specifier, context);
}
