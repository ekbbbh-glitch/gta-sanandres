# Neon Şehir

Tarayıcıda oynanan, özgün 3 boyutlu açık dünya şehir oyunu (Three.js). Derleme gerektirmez.

## Kontroller
W A S D yürü/sür/uç · Shift koş (helikopter: alçal) · Boşluk zıpla/el freni/yüksel · **F** etkileşim
(araç, kapı, asansör, spor aleti, market, yatak) · **G** merdivenden in · **M** büyük harita
(tıkla = GPS hedefi) · **P** telefon · Fare kamera · Sol tık yumruk · H korna · T zamanı hızlandır ·
Q gölge · Esc duraklat

## Özellikler
- **Hikâye modu** (7 bölüm) ve **Serbest mod**; ilerleme otomatik kaydedilir (tarayıcıda).
- **Girilebilir binalar**: her bina/kat farklı üretilir; lobi, asansör, merdiven, açık/kilitli daireler.
- **Kendi evin**: Site Apartmanı 3B. Yatak (uyku), buzdolabı, gardırop, barfiks, TV.
- **Helikopter pistleri**: 3 kulenin çatısında helikopter. Üst kattan merdivenle çatıya çık, uç.
- **Spor**: Calisthenics parkı (barfiks, paralel, şınav…), spor salonları (bench, squat, dambıl, koşu bandı), oyun parkı.
- **Vücut sistemi**: spor kası yavaş yavaş büyütür; abur cubur göbek yapar ve kası eritir.
- **Dükkânlar**: market (bakkal), burger, döner, kafe, spor barı.
- **Telefon**: arama, mesajlar, sağlık, karakter değiştirme, görevler, taksi, ayarlar.
- **3 karakter**: Deniz, Kemal, Mira (hikâyede açılır, telefondan geçilir).

## Render'da yayınlama
1. Render > New > Static Site > bu depoyu seç.
2. Build Command: boş bırak. Publish Directory: `.`
   (Depodaki `render.yaml` ile Blueprint olarak da bağlanabilir.)

## Test
Tarayıcı ve GPU olmadan mantık testleri:

    node test/sim.mjs
    node test/chase.mjs
    for t in smoke body interiors heli story features; do node --import ./test/register.mjs test/$t.mjs; done
