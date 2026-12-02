# Neon Şehir

Tarayıcıda oynanan, özgün 3 boyutlu açık dünya şehir oyunu (Three.js). Derleme gerektirmez.

## Kontroller
W A S D yürü/sür · Shift koş · Boşluk zıpla/el freni · F araca bin/in · Fare kamera (ok tuşları da) ·
Sol tık yumruk · H korna · T zamanı hızlandır · Q gölge aç/kapat · Esc duraklat

## Oynanış
- Sarı işarete ulaş, para kazan.
- Yayalara/araçlara çarparsan arananlık yıldızı artar, polis kovalar.
- Polisten 9 sn uzak kal ya da yakalanma.

## Render'da yayınlama
1. Render > New > Static Site > bu depoyu seç.
2. Build Command: boş bırak. Publish Directory: `.`
   (Depodaki `render.yaml` ile Blueprint olarak da bağlanabilir.)

## Test
Tarayıcı olmadan mantık testleri:

    node test/sim.mjs      # trafik şeritte kalıyor mu
    node test/chase.mjs    # polis oyuncuya ulaşıyor mu
    node --import ./test/register.mjs test/smoke.mjs   # uçtan uca oyun testi
