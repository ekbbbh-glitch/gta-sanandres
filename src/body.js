// Vücut sistemi: kas, yağ, kondisyon. Saf mantık (three.js'e bağımlı değil).
import { clamp } from './config.js';

export function createBody(muscle = 0.15, fat = 0.25) {
  return { muscle, fat, stamina: 1, fatigue: 0, sets: 0, meals: 0 };
}

// Ekipman çarpanları: spor salonu parktan daha verimli
export const EQUIP = {
  pullup:   { name: 'Barfiks',        mult: 1.0, burn: 1.0, tag: 'park' },
  dip:      { name: 'Paralel bar',    mult: 1.0, burn: 1.0, tag: 'park' },
  pushup:   { name: 'Şınav',          mult: 0.8, burn: 0.9, tag: 'park' },
  monkey:   { name: 'Tırmanma barı',  mult: 0.9, burn: 1.0, tag: 'park' },
  bench:    { name: 'Bench press',    mult: 1.6, burn: 1.0, tag: 'gym' },
  dumbbell: { name: 'Dambıl',         mult: 1.3, burn: 0.9, tag: 'gym' },
  squat:    { name: 'Squat rafı',     mult: 1.5, burn: 1.1, tag: 'gym' },
  treadmill:{ name: 'Koşu bandı',     mult: 0.3, burn: 2.4, tag: 'gym' },
};

export const REPS_PER_SET = 8;

// Bir tekrar. quality 0..1 (zamanlama). Gelişim yavaştır: ~60 set ile ciddi fark.
export function doRep(body, kind, quality) {
  const e = EQUIP[kind];
  if (!e) return { gain: 0 };
  const tired = 1 - 0.75 * clamp(body.fatigue, 0, 1);       // yorgunken kazanç azalır
  const room = 1 - body.muscle;                               // tavana yaklaştıkça yavaşlar
  const gain = 0.0004 * e.mult * (0.35 + 0.65 * quality) * tired * (0.4 + 0.6 * room);
  body.muscle = clamp(body.muscle + gain, 0, 1);
  body.fat = clamp(body.fat - 0.0005 * e.burn * (0.5 + 0.5 * quality), 0, 1);
  body.fatigue = clamp(body.fatigue + 0.018, 0, 1);
  body.stamina = clamp(body.stamina - 0.025, 0, 1);
  return { gain };
}

export function finishSet(body) { body.sets++; }

// Yemek: { kcal (0..), protein (0..1), junk (0..1) }
// Abur cubur: göbek büyür, kas erir. Sağlıklı/proteinli yemek zararsız ya da hafif faydalı.
export function eat(body, food) {
  const fatGain = 0.0000028 * food.kcal * (0.6 + 0.8 * food.junk);
  const muscleLoss = 0.0025 * food.junk * (0.5 + body.fat);
  const muscleGain = 0.0008 * food.protein * (1 - body.fat * 0.6);
  body.fat = clamp(body.fat + fatGain, 0, 1);
  body.muscle = clamp(body.muscle - muscleLoss + muscleGain, 0, 1);
  body.stamina = clamp(body.stamina + 0.25 * (food.energy ?? 0.5), 0, 1);
  body.meals++;
  return { fatGain, muscleLoss, muscleGain };
}

// Oyun saati geçtikçe: antrenman yoksa kas yavaşça erir, yorgunluk geçer
export function tick(body, gameHours, active = false) {
  body.fatigue = clamp(body.fatigue - gameHours * 0.06, 0, 1);
  body.stamina = clamp(body.stamina + gameHours * 0.5, 0, 1);
  const decay = 0.00045 * gameHours * (0.4 + body.fat);
  body.muscle = clamp(body.muscle - decay, 0, 1);
  if (!active) body.fat = clamp(body.fat + 0.00005 * gameHours, 0, 1);
}

// Uyku: yorgunluk sıfırlanır
export function sleep(body, hours) {
  tick(body, hours, false);
  body.fatigue = 0;
  body.stamina = 1;
}

// Koşarken kondisyon harcanır
export function sprint(body, dt) {
  body.stamina = clamp(body.stamina - dt * 0.09 * (1 + body.fat * 1.4 - body.muscle * 0.3), 0, 1);
  body.fat = clamp(body.fat - dt * 0.00002, 0, 1);
}

export function rest(body, dt, walking) {
  body.stamina = clamp(body.stamina + dt * (walking ? 0.12 : 0.22), 0, 1);
}

// Türetilmiş değerler (telefon "Sağlık" uygulaması ve model için)
export function derived(b) {
  const weight = 52 + b.muscle * 30 + b.fat * 55;
  const bodyFatPct = 6 + b.fat * 34;
  return {
    weight: Math.round(weight * 10) / 10,
    bodyFatPct: Math.round(bodyFatPct * 10) / 10,
    musclePct: Math.round(b.muscle * 100),
    runMult: clamp(1 + b.muscle * 0.12 - b.fat * 0.35, 0.65, 1.15),
    punchPower: 1 + b.muscle * 1.5,
    // model ölçekleri
    arm: 1 + b.muscle * 1.1 + b.fat * 0.25,
    leg: 1 + b.muscle * 0.45 + b.fat * 0.25,
    chest: 1 + b.muscle * 0.38 + b.fat * 0.14,
    belly: clamp((b.fat - 0.28) * 2.2, 0, 1.2),   // göbek ancak yağ belli seviyeyi aşınca
    shoulder: 1 + b.muscle * 0.3,
  };
}

export function bodyLabel(b) {
  const d = derived(b);
  if (b.fat > 0.65) return 'Obez';
  if (b.fat > 0.5) return 'Kilolu';
  if (b.muscle > 0.7 && b.fat < 0.3) return 'Kaslı atlet';
  if (b.muscle > 0.45) return 'Kaslı';
  if (b.fat < 0.2 && b.muscle > 0.25) return 'Fit';
  if (b.fat < 0.22) return 'Zayıf';
  void d;
  return 'Normal';
}
