# Rec.709 monitör simülatörü

SDR Rec.709 görüntüyü dört referans monitörün davranışıyla gösteren video oynatıcı. Kurulum yok:
`index.html` dosyasını güncel bir tarayıcıda açın, videonuzu sürükleyip bırakın. Dosyalar cihazdan çıkmaz.

| Bölüm | Simüle edilen siyah (100 nit beyaz) | Tam beyazda sınır | Panel |
|---|---|---|---|
| Sony BVM-HX3110 | 0,001 nit (varsayım; Sony kontrast yayımlamıyor) | 1.000 nit | 4096×2160 LCD |
| EIZO ColorEdge PROMINENCE CG1 | 0,001 nit (1.000 nit ÷ 1.000.000) | ABL yok | 4096×2160 IPS |
| EIZO ColorEdge CG2700X | 0,074 nit (1.350:1, bağımsız ölçüm) | ABL yok | 3840×2160 IPS |
| FSI XMP310 | 0,00067 nit | 250 nit | 3840×2160 QD-OLED |

Her değerin kaynağı ve türü (üretici, ölçüm, hesap, varsayım) `js/monitors.js` içinde ve arayüzde yazılıdır.

## Nasıl çalışır

1. Video kod değerleri okunur. Açılışta gömülü bir klip tarayıcının YCbCr→RGB dönüşümünü ölçer; 2 koddan
   fazla sapıyorsa kareler WebCodecs ile ham düzlemlerden alınır ve oynatıcının kendi shader'ı çevirir.
2. `js/model.js`: EOTF (2.2 / 2.35 / 2.4 / 2.6 / sRGB / BT.1886) → panel siyahı → ABL → renk uzayı ve beyaz noktası → nit.
3. Sonuç izleyicinin ekranına eşlenir (göreli veya mutlak nit), P3 ekranda `display-p3` çıkış verir, dither ekler.

Aynı matematik `js/renderer.js` içinde GLSL olarak durur. Bir formülü değiştirirseniz ikisini birlikte değiştirin;
tarayıcı testi farkı 1 kod sınırında yakalar.

## Sınırlar

- Ekranınızın gösteremediği siyah ve parlaklık eklenemez. Fark için false color, gölge yükseltme ve piksel ölçeri kullanın.
- Çıkış 8 bit. ProRes ve DNxHR tarayıcıda açılmaz.
- Görüş açısı, tepki süresi, homojenlik, metamerizm ve HDR modları simüle edilmez.
- Son renk kararı için kullanılmaz. Üreticilerle bağlantısı yoktur.

## Testler

```sh
node --test test/model.test.js     # renk matematiği
node --test test/browser.test.js   # playwright, chromium ve ffmpeg gerekir
```

Yeni monitör eklemek için `js/monitors.js` içindeki `MONITORS` listesine bir profil ekleyin.
