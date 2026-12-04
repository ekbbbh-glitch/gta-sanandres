// Yiyecek menüleri: dükkân başına ürün listesi
// kcal ~ yağ etkisi, junk: abur cubur oranı, protein: kasa faydası, energy: kondisyon
export const FOODS = {
  su:        { name: 'Su',               price: 2,  kcal: 0,    junk: 0,    protein: 0,   energy: 0.1 },
  ekmek:     { name: 'Ekmek',            price: 3,  kcal: 250,  junk: 0.15, protein: 0.1, energy: 0.4 },
  sut:       { name: 'Süt',              price: 4,  kcal: 150,  junk: 0.05, protein: 0.5, energy: 0.3 },
  yumurta:   { name: 'Haşlanmış yumurta',price: 4,  kcal: 160,  junk: 0,    protein: 0.9, energy: 0.4 },
  muz:       { name: 'Muz',              price: 3,  kcal: 100,  junk: 0,    protein: 0.1, energy: 0.5 },
  cikolata:  { name: 'Çikolata',         price: 5,  kcal: 530,  junk: 0.9,  protein: 0,   energy: 0.4 },
  cips:      { name: 'Cips',             price: 6,  kcal: 540,  junk: 1.0,  protein: 0,   energy: 0.2 },
  kola:      { name: 'Kola',             price: 4,  kcal: 420,  junk: 1.0,  protein: 0,   energy: 0.3 },
  tavuk:     { name: 'Izgara tavuk',     price: 14, kcal: 380,  junk: 0.1,  protein: 1.0, energy: 0.6 },
  salata:    { name: 'Salata',           price: 9,  kcal: 150,  junk: 0,    protein: 0.2, energy: 0.3 },
  burger:    { name: 'Burger menü',      price: 12, kcal: 1000, junk: 0.95, protein: 0.3, energy: 0.6 },
  pizza:     { name: 'Pizza dilimi',     price: 8,  kcal: 700,  junk: 0.85, protein: 0.2, energy: 0.5 },
  doner:     { name: 'Döner dürüm',      price: 10, kcal: 750,  junk: 0.6,  protein: 0.6, energy: 0.6 },
  baklava:   { name: 'Baklava',          price: 9,  kcal: 800,  junk: 0.95, protein: 0.05,energy: 0.4 },
  kahve:     { name: 'Kahve',            price: 5,  kcal: 20,   junk: 0,    protein: 0,   energy: 0.4 },
  protein:   { name: 'Protein shake',    price: 16, kcal: 220,  junk: 0,    protein: 1.0, energy: 0.5 },
};

export const MENUS = {
  grocery:    ['su', 'ekmek', 'sut', 'yumurta', 'muz', 'cikolata', 'cips', 'kola'],
  gym:        ['su', 'protein', 'muz'],
  burger:     ['burger', 'pizza', 'kola', 'salata', 'tavuk'],
  doner:      ['doner', 'baklava', 'salata', 'kola', 'su'],
  cafe:       ['kahve', 'baklava', 'sut', 'cikolata', 'su'],
  home:       ['yumurta', 'sut', 'muz', 'su'],       // evdeki buzdolabı (ücretsiz)
};
