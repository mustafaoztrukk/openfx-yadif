# Akıllı Primary

DaVinci Resolve için otomatik primary. Her planı ölçer ve siyah noktası, beyaz noktası,
orta ton (gamma) ile beyaz ayarını o plana göre hesaplayıp node'a yazar.

Düz bir `.cube` LUT bunu yapamaz, çünkü LUT sabit bir tablodur ve görüntüyü ölçemez.
Bu araç LUT yerine Resolve'un script menüsünden çalışır. Ücretsiz Resolve'da çalışacak
şekilde yazıldı: Lua kullanır, ek kurulum (Python vb.) gerektirmez.

> **Durum:** Script'ler gerçek Resolve'da değil, Resolve API'sini taklit eden bir test
> ortamında denendi (`tests/`). İlk denemeyi timeline'ın bir kopyasında yapın.

## Kurulum (macOS)

Terminal'de bu klasörün içinde:

```bash
bash install.sh
```

Dosyalar şuraya kopyalanır:
`~/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts/Utility/`

Elle kurmak isterseniz `scripts/` içindeki dört dosyayı aynı klasöre kopyalamanız yeterli.
Resolve açıksa menünün güncellenmesi için yeniden başlatın.

## Kullanım

Resolve'da **Workspace > Scripts** menüsünde üç komut çıkar:

| Komut | Ne yapar |
|---|---|
| **Akilli Primary - Aktif Klip** | Playhead'in altındaki klibi, playhead'in durduğu kareye göre ayarlar. Önce bununla deneyin. |
| **Akilli Primary - Tum Timeline** | Timeline'daki bütün klipleri sırayla ölçer ve ayarlar (her klibin ortasındaki kare). |
| **Akilli Primary - Sifirla (Aktif Klip)** | Playhead'in altındaki klipte node'un Slope/Offset/Power değerlerini sıfırlar. |

Ne yaptığını görmek için önce **Workspace > Console**'u açın; her klip için yazılan
değerler ve ölçümler orada listelenir. Script Color sayfasına kendisi geçer.

### Bilmeniz gerekenler

- Değerler **node 1**'e CDL olarak (Slope / Offset / Power) yazılır. O node'daki mevcut
  Slope/Offset/Power **silinir**. Node 1'i denge (balance) node'u olarak boş bırakın,
  look'u sonraki node'larda yapın. Başka bir node kullanmak için ayarlardaki `node`
  değerini değiştirin.
- İşlemden önce klipte yeni bir **color version** açılır ("Akilli Primary", "Akilli
  Primary 2" ...). Eski grade bir önceki versiyonda durur; beğenmezseniz oraya dönün.
  İstemiyorsanız `yedek_versiyon = false` yapın.
- Script sonucu **ekranda görünen görüntüye göre** ayarlar: değeri yazar, kareyi tekrar
  ölçer, hedefe oturana kadar düzeltir. Bu yüzden node'dan sonra LUT, CST ya da renk
  yönetimi olsa da çalışır. Rec.709 malzemede klip başına 2 kare dışa aktarılır, log
  malzemede 3-5.
- Lift/gamma/gain mantığı Rec.709 görüntü içindir. Log malzemede en öngörülebilir sonuç,
  dönüşüm (LUT/CST) **önce**, Akıllı Primary node'u **sonra** geldiğinde alınır.
- Üst track'te başka bir klibin altında kalan klipler, başlıklar ve generator'lar atlanır.

## Ne ayarlanır

| | Nasıl |
|---|---|
| Siyah noktası | En koyu %1,5'lik bölge `hedef_siyah` seviyesine çekilir. Zaten sıfırda kırpılmış siyahlara dokunulmaz. |
| Beyaz noktası | En parlak %1,5'lik bölge `hedef_beyaz` seviyesine doğru çekilir. |
| Gamma | Medyan parlaklık `hedef_orta` seviyesine doğru kısmen çekilir (R, G, B için aynı Power). |
| Beyaz ayarı | Griye en yakın renk kümesi bulunur (duvar, yol, bulut, beyaz kıyafet gibi nötr yüzeyler) ve R/G/B slope oranlarıyla nötre çekilir. |
| Gölge dengesi | Aynı işlem gölgeler için R/G/B offset farklarıyla yapılır. |
| Doygunluk | Yalnızca node'dan sonra LUT ya da log dönüşümü varsa, kontrastın yarattığı doygunluk artışı Sat ile dengelenir. |

### Kelvin hakkında

Resolve'un script arayüzü **Temp / Tint** düğmelerine erişim vermiyor; script yalnızca
CDL ve LUT yazabiliyor. Bu yüzden beyaz ayarı Temp düğmesiyle değil, aynı görsel sonucu
veren R/G/B slope oranlarıyla yapılır. Console'da nötr bölgelerin yaklaşık kaç Kelvin
göründüğü yazılır (ör. "nötrler yaklaşık 4600K görünüyordu (sıcak)"); bu bir tahmindir.

### Beyaz ayarı ne zaman yapılmaz

Araç bilerek temkinlidir. Karede yeterince büyük bir nötr bölge yoksa (tamamen ahşap,
gökyüzü, yeşillik, yakın plan ten) rengi düzeltmez ve Console'a "güvenilir nötr bölge
yok" yazar; o planlarda yalnızca ton ayarlanır. Yanlış beyaz ayarı, hiç yapılmamasından
daha kötüdür. Bu planlarda beyaz ayarını elle yapmanız gerekir.

## Ayarlar

`akilli_primary.core` dosyasının başındaki `AYAR` tablosunu bir metin düzenleyiciyle
değiştirin (kurulumdan sonra Scripts/Utility klasöründeki kopyayı). `install.sh`'i
tekrar çalıştırmak bu değişiklikleri siler.

| Ayar | Varsayılan | Açıklama |
|---|---|---|
| `node` | 1 | Değerlerin yazılacağı node. |
| `hedef_siyah` | 0.03 | Siyah seviyesi (0-1). 10 bit skopta yaklaşık 30. |
| `hedef_beyaz` | 0.93 | Beyaz seviyesi (0-1). 10 bit skopta yaklaşık 950. |
| `hedef_orta` | 0.40 | Orta tonun çekileceği seviye. |
| `siyah_gucu` | 1.0 | Siyah düzeltme gücü (0 = dokunma). |
| `beyaz_gucu` | 0.75 | Beyaz düzeltme gücü. Düşürmek, parlak bölgesi olmayan planların aşırı açılmasını önler. |
| `orta_gucu` | 0.4 | Gamma düzeltme gücü. Gece planlarında düşürün. |
| `wb_gucu` | 0.85 | Beyaz ayarı gücü (0 = renge dokunma). |
| `max_kontrast` / `min_kontrast` | 2.5 / 0.5 | Görüntünün en fazla ne kadar açılıp sıkıştırılabileceği. |
| `ornek_kareler` | `{ 0.5 }` | Tüm Timeline modunda klibin neresinden ölçüm alınacağı. `{ 0.2, 0.5, 0.8 }` üç kare ölçer, üç kat yavaştır. |
| `yedek_versiyon` | true | İşlemden önce yeni color version aç. |
| `doygunluk` | 1.0 | Doygunluk çarpanı. |
| `max_tur` | 6 | Klip başına en fazla düzeltme turu. |
| `bekleme` | 0.0 | Her kare dışa aktarımından önce bekleme (sn). Ölçümler tutarsızsa 0.2 yapın. |

## Sorun giderme

- **Menüde görünmüyor:** Dosyalar `Fusion/Scripts/Utility` klasöründe mi, Resolve yeniden
  başlatıldı mı kontrol edin.
- **"kare disa aktarilamadi":** Color sayfası açık ve viewer'da görüntü olmalı. Script
  kareyi sırasıyla PPM, BMP, TIFF ve DPX olarak dışa aktarmayı dener.
- **"node 1 goruntuyu degistirmiyor":** Node kapalı ya da klip kilitli olabilir.
- **"hedefe tam oturmadi":** Node'dan sonraki işlemler kanalları birbirine karıştırıyorsa
  (film LUT'u gibi) olabilir; en yakın sonuç bırakılır.

## Testler

`tests/` klasörü script'leri sahte bir Resolve API'sine karşı çalıştırır: bilinen
pozlama, kontrast ve renk hataları verilmiş fotoğraflar; düz, log, lineer ve LUT'lu
çalışma alanları; drop-frame timecode, çoklu track, kilitli klip ve dosya biçimleri.

```bash
tests/run_all.sh
```

LuaJIT, Python (numpy, Pillow, tifffile, scikit-image) ve ffmpeg gerekir.
