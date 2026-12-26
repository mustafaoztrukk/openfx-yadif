# Rec.709 monitör simülatörü

SDR Rec.709 görüntüyü dört referans monitörün davranışıyla gösteren video oynatıcı. Kurulum yok:
`index.html` dosyasını güncel bir tarayıcıda açın, videonuzu sürükleyip bırakın. Dosyalar cihazdan çıkmaz.

## İki renk kipi

- **Panelin kendi rengi** (varsayılan): Rec.709 sinyal, monitör Native ayarındaymış gibi panelin kendi ana renkleriyle çizilir.
  Dört monitörün renk farkı burada görünür ve kare başına ΔE2000 olarak ölçülür.
- **Rec.709'a kalibre**: doygun renkler eşleşir; HX3110'un kaydırılmış beyazı, siyah, parlaklık sınırı ve kadraj farkı kalır.

"Fark neye göre" seçimi ölçümün referansını belirler: Rec.709 veya monitörlerden biri. Dörtlü görünümdeki "Birbirlerinden farkı"
düğmeleri iki monitörü bölünmüş ekranda açar.

### Telefonda

Video "Galeriden seç" veya "Dosyalardan seç" ile açılır. Tam ekran sahnenin köşesindeki düğmeyle ya da telefon yan çevrilince açılır;
tarayıcının tam ekran özelliğine bağlı değildir (iPhone sayfalara vermez). Tek monitörde görüntü telefon dikken 90° çevrilir.

### HX3110 ile CG1

İkisi için de DCI-P3 ana renkleri kabul edildi; aradaki fark D65 beyazından gelir. Sony'nin fabrika D65'i ofsetlidir
(x 0,3067 y 0,3180; standart D65'ten −0,006 / −0,011), CG1'inki standart D65'tir. Fark beyazda ΔE 5,7, orta gride 3,5, açık tende 2,1,
saf renklerde sıfıra yakındır. Sony'nin sonraki önerisi (y 0,3205) ve ofsetsiz D65 beyaz noktası seçeneklerinde var.

| Monitör | Native K / Y / M (xy) | Dayanak |
|---|---|---|
| CG2700X | 0,6894 0,3085 / 0,2080 0,7333 / 0,1503 0,0449 | Monitörün EDID kaydı (linuxhw/EDID) |
| XMP310 | 0,6835 0,3046 / 0,2441 0,7089 / 0,1435 0,0556 | Varsayım: aynı boyda QD-OLED kullanan ASUS ve Gigabyte modellerinin EDID'si |
| HX3110, CG1 | DCI-P3 | Varsayım: üreticiler yayımlamıyor |

Kolorimetreyle ölçtüğünüz değerleri monitör bölümündeki "Native renk noktaları" alanına yazabilirsiniz.

## Rec.709'a kalibre kipte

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

- Ekranınızın gösteremediği siyah ve parlaklık eklenemez. Fark için ışık haritası, gölge yükseltme ve piksel ölçeri kullanın.
- Çıkış 8 bit. ProRes ve DNxHR tarayıcıda açılmaz.
- Görüş açısı, tepki süresi, homojenlik, metamerizm ve HDR modları simüle edilmez.
- Son renk kararı için kullanılmaz. Üreticilerle bağlantısı yoktur.

## Testler

```sh
node --test test/model.test.js     # renk matematiği
node --test test/browser.test.js   # playwright, chromium ve ffmpeg gerekir
```

Yeni monitör eklemek için `js/monitors.js` içindeki `MONITORS` listesine bir profil ekleyin.
