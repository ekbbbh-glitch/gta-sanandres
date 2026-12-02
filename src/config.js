// Ortak sabitler ve yardımcı fonksiyonlar (three.js'e bağımlı değil)

export const C = 80;            // yol aralığı (metre)
export const R = 18;            // yol genişliği
export const N = 4;             // yollar -N..N arasında
export const LIM = N * C;       // şehir yarıçapı (yol merkezleri)
export const WORLD = LIM + 60;  // görünmez sınır
export const LANE = 4.2;        // şerit merkezinin yol eksenine uzaklığı

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// a - b farkını [-PI, PI] aralığına getirir
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Sağdan trafik: yol eksenine dik koordinattaki şerit kayması
export function laneOff(axis, dir) {
  return axis === 'x' ? dir * LANE : -dir * LANE;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
