import { generateCity, CityMap } from '../src/citydata.js';
import { HeliBody, surfaceAt } from '../src/helicopter.js';
let fails = 0;
const t = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) fails++; };
const city = generateCity(), map = new CityMap(city);
const surf = (x, z, y) => surfaceAt(city, map, x, z, y);
const pad = city.helipads[0];

// Çatıda yüzey yüksekliği
t(Math.abs(surf(pad.x, pad.z, pad.y + 5) - pad.y) < 0.01, `çatı yüzeyi: ${surf(pad.x, pad.z, pad.y + 5).toFixed(2)} (beklenen ${pad.y.toFixed(2)})`);
t(surf(pad.x, pad.z, 5) < 1, 'binanın yanından (alçakta) yüzey zemin sayılır');

// Çatıdan kalkış ve uçuş
const toCenter = Math.atan2(-pad.x, -pad.z);   // dünyanın merkezine doğru bak
const h = new HeliBody(pad.x, pad.y, pad.z, toCenter);
h.on = true;
const dt = 1 / 60;
const run = (sec, inp) => { for (let i = 0; i < sec * 60; i++) h.step(dt, inp, map, surf); };
run(3, { fwd: 0, yaw: 0, lift: 1 });
t(h.y - pad.y < 1, `rotor devri dolmadan kalkmaz (y+${(h.y - pad.y).toFixed(1)})`);
run(8, { fwd: 0, yaw: 0, lift: 1 });
t(h.y - pad.y > 20, `yükseldi: +${(h.y - pad.y).toFixed(0)} m`);
run(8, { fwd: 1, yaw: 0, lift: 0 });
t(Math.abs(h.fwd) > 30, `ileri hız ${h.fwd.toFixed(0)} m/s`);
t(Number.isFinite(h.x) && Number.isFinite(h.y), 'konum sonlu');

// Alçak uçuşta binaya çarpma: çatının altından düz git
const h2 = new HeliBody(0, 40, 0, Math.PI / 2); h2.on = true; h2.spool = 1;
let hits = 0;
for (let i = 0; i < 60 * 40; i++) { h2.step(dt, { fwd: 1, yaw: 0, lift: 0 }, map, surf); if (h2.impact > 1) hits++; }
const o = { dx: 0, dz: 0, hit: false }; map.push(h2.x, h2.z, 0.5, o, h2.y);
t(!o.hit, 'alçak uçuşta binanın içine girmedi');

// Yüksekten bina üstünden geçer
const h3 = new HeliBody(-300, 200, 0, Math.PI / 2); h3.on = true; h3.spool = 1;
let blocked = false;
for (let i = 0; i < 60 * 25; i++) { h3.step(dt, { fwd: 1, yaw: 0, lift: 0 }, map, surf); if (h3.impact > 1 && h3.x < 370) blocked = true; }
t(!blocked && h3.x > 300, `yüksekten binaların üstünden geçti (x=${h3.x.toFixed(0)})`);

// Çatıya iniş
const h4 = new HeliBody(pad.x, pad.y + 30, pad.z, 0); h4.on = true; h4.spool = 1;
for (let i = 0; i < 60 * 15; i++) h4.step(dt, { fwd: 0, yaw: 0, lift: -1 }, map, surf);
t(Math.abs(h4.y - pad.y) < 0.2 && h4.onGround && h4.health === 100, `çatıya yumuşak iniş (y=${h4.y.toFixed(2)}, sağlık ${h4.health})`);
t(h4.x === pad.x, 'inerken pad konumunda kaldı (çatıdan atılmadı)');
process.exit(fails ? 1 : 0);
