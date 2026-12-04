// Oynanabilir karakterler (hepsi özgün). Durum (vücut, para, konum) oyun sırasında tutulur.
import { createBody } from './body.js';

export const CHAR_DEFS = {
  deniz: {
    id: 'deniz', name: 'Deniz Aksoy', short: 'Deniz', role: 'Yeni gelen',
    look: { skin: 0xe0ac69, shirt: 0xff2fa0, pants: 0x1b1b2a, hair: 0x2a1a10, female: false },
    muscle: 0.15, fat: 0.24, money: 120,
    driving: 1.0,
    bio: 'İşini kaybedip şehre gelen genç. Borcunu kapatmak zorunda.',
  },
  kemal: {
    id: 'kemal', name: 'Kemal "Kuzgun" Yıldız', short: 'Kemal', role: 'Eski boksör',
    look: { skin: 0xc68642, shirt: 0x22e6ff, pants: 0x2c3e50, hair: 0x111111, female: false },
    muscle: 0.58, fat: 0.30, money: 400,
    driving: 0.9,
    bio: 'Spor salonunun sahibi. Güçlü ama son yıllarda kendini salmış.',
  },
  mira: {
    id: 'mira', name: 'Mira Demirci', short: 'Mira', role: 'Sürücü & hacker',
    look: { skin: 0xffdbac, shirt: 0xa56bff, pants: 0x1b1b1b, hair: 0x8e2de2, female: true },
    muscle: 0.30, fat: 0.14, money: 800,
    driving: 1.35,        // araç hasarını azaltır
    bio: 'Şehrin kameralarını ve yollarını ezbere bilir.',
  },
};

export const CHAR_ORDER = ['deniz', 'kemal', 'mira'];

// Yeni oyun için karakter durumları
export function newCharStates() {
  const s = {};
  for (const id of CHAR_ORDER) {
    const d = CHAR_DEFS[id];
    s[id] = {
      id, body: createBody(d.muscle, d.fat), money: d.money,
      pos: null,            // { x, z, inside? } son konum (aktif olmayan karakter orada durur)
      unlocked: id === 'deniz',
      outfit: 0,
    };
  }
  return s;
}

// Kıyafet seçenekleri (gardırop): gömlek rengi döngüsü
export const OUTFITS = [null, 0x27ae60, 0xf39c12, 0x2980b9, 0xecf0f1, 0x1b1b1b, 0xc0392b];
