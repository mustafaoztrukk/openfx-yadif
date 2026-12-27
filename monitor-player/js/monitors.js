/* Monitör profilleri. Her teknik satırın türü yazılı:
   r = üreticinin yayını, o = bağımsız ölçüm, h = yayımlanmış sayılardan hesap, v = varsayım. */
(function (root) {
  'use strict';
  const SRC = {
    sony:   ['Sony teknik sayfası', 'https://pro.sony/ue_US/products/broadcastpromonitors/bvm-hx3110'],
    sonypdf: ['Sony teknik PDF', 'https://pro.sony/en_BE/pdf/bvm-hx3110'],
    sonyman: ['Sony kullanım kılavuzu', 'https://www.sony.com/electronics/support/res/manuals/5054/5bb4d82a422ff98cf0482c682d7e7643/50542151M.pdf'],
    hx310:  ['Sony BVM-HX310 sayfası', 'https://pro.sony/ue_US/pdf/bvm-hx310'],
    cg1:    ['EIZO CG1 sayfası', 'https://www.eizoglobal.com/products/coloredge/cg1/index.html'],
    cg1pdf: ['EIZO CG1 veri sayfası', 'https://cdn.eizo.eu/fileadmin/datasheet/PROMINENCE_CG1_en-EN.pdf'],
    cg1news: ['EIZO CG1 duyurusu', 'https://www.eizo.eu/newsroom/newsroom-detail/coloredge-prominence-cg1'],
    cg27s:  ['EIZO CG2700S kılavuzu', 'https://www.eizoglobal.com/support/db/files/manuals/03V60020C1/UM-CG2700S-en-US-03V60020C1.pdf'],
    cg27:   ['EIZO CG2700X veri sayfası', 'https://www.eizo.eu/fileadmin/datasheet/CG2700X_en-EN.pdf'],
    cg27man: ['EIZO CG2700X kılavuzu', 'https://www.eizoglobal.com/support/db/files/manuals/03V60124B1/UM-CG2700X-en-US-03V60124B1.pdf'],
    edid:   ['CG2700X EDID kaydı', 'https://github.com/linuxhw/EDID/blob/master/Digital/Eizo/ENC3292/97420A193720'],
    edidqd: ['ASUS PG32UCDM EDID kaydı', 'https://github.com/linuxhw/EDID/blob/master/Digital/ASUS/AUS32F2/336F48020011'],
    fsimat: ['FSI ölçüm kılavuzu', 'https://flandersscientific.com/uploads/media/FSIColorMatrixInstructions.pdf'],
    sonycm: ['Sony renk eşleme belgesi', 'https://pro.sony/s3/2021/01/22153635/Monitor_Colormatching_v100_201222_E.pdf'],
    sonyawa: ['Sony beyaz ayarı kılavuzu 1.8', 'https://www.sony.jp/pro-monitor/download/pdf/Monitor_AutoWhiteAdjustment_User_Guide_V1_8_jp.pdf'],
    prad:   ['PRAD testi', 'https://cdn.eizo.de/fileadmin/Media_Content/Awards/international-en/ColorEdge/CG2700X/PRAD_Review_CG2700X_EN.pdf'],
    guide:  ['Guide Gestion des Couleurs', 'https://www.guide-gestion-des-couleurs.com/test-ecran-eizo-cg2700x.html'],
    dcw:    ['Digital Camera World', 'https://www.digitalcameraworld.com/reviews/eizo-coloredge-cg2700x'],
    fsi:    ['FSI XMP310 sayfası', 'https://flandersscientific.com/products/XMP310'],
    fsitech: ['FSI teknik özet', 'https://flandersscientific.com/uploads/media/XMP310TechnicalOverview.pdf'],
    fsiman: ['FSI XMP kılavuzu', 'https://flandersscientific.com/uploads/manuals/XMP-Manual.pdf'],
    fsiabl: ['FSI ABL anlatımı', 'https://flandersscientific.com/vlogs/proprietary-adaptive-apl-algorithm']
  };
  const DEF = { gamut: '709', eotf: '2.4', white: 'D65', lw: 100 };

  const MONITORS = [
    {
      id: 'hx3110', maker: 'Sony', name: 'BVM-HX3110', panel: 'LCD, çift katmanlı', diag: 30.5,
      px: [4096, 2160], mm: [685.7, 361.6], maxNits: 1000,
      black: { type: 'fixed', nits: 0.001, cr: 1e6, guess: true },
      abl: { win: 10, peak: 4000, full: 1000 },
      reflect: 0.011, def: Object.assign({}, DEF, { white: 'D65S' }),
      native: { xy: [[0.680, 0.320], [0.265, 0.690], [0.150, 0.060]],
        text: 'Birimin kendi üç ana rengi, verebildiği en geniş alan. Sony koordinatları yayımlamadığı için DCI-P3 kabul edildi. Rec.709 görüntü bu ayarda olduğundan doygun çıkar: kırmızı, sarı ve yeşil canlanır, mavi neredeyse değişmez.' },
      gamuts: ['709', 'ebu', 'smptec', 'p3', '2020'], eotfs: ['2.2', '2.4', '2.6', '1886'], whites: ['D65S', 'D65R', 'D65', 'D60S', 'D50S', 'D93S', 'DCI'],
      lead: 'Beyaz, gri ve ten biraz soğuk görünür; siyahlar çok derindir. Kare ne kadar parlak olursa olsun parlaklık düşmez.',
      points: [
        ['Renk', 'BT.709 modunda ana renkler Rec.709’a eşlenir; kapsama %100.'],
        ['Beyaz', 'Sony, D65’i bilerek kaydırıyor: LCD’nin beyazı göze BVM-X300 OLED ve CRT gibi görünsün diye x 0,006, y 0,011 düşük. Simülasyon ölçü aletinin gördüğünü çizer, bu yüzden beyaz hafif mavi-macentadır. Gerçek monitörün önünde gözünüz bu kaymayı daha az görebilir. Kaydırılmamış beyaz için Beyaz noktası’ndan “D65 (standart)” seçin.'],
        ['Siyah', 'Sony bu model için kontrast oranı yayımlamıyor. Simülasyon, önceki model HX310’un 1.000.000:1 değerini 1.000 nit’e uygular: 0,001 nit. Gerçek cihaz bundan daha iyi olabilir.'],
        ['Parlaklık', 'Tam ekranda bile 1.000 nit veren panel, 100 nit’lik SDR’de sınırlayıcıya hiç yaklaşmaz.'],
        ['Kadraj', 'Panel 17:9. UHD (3840) görüntüde iki yanda 128’er piksel boş kalır; oynatıcı bu boşluğu gösterir. Tam ekranda boşluk gösterilmez.']
      ],
      spec: [
        ['Native kip', 'Var: birimin kendi üç ana rengi', 'r', 'sonyman'],
        ['Native renk noktaları (xy)', 'K 0,680 0,320; Y 0,265 0,690; M 0,150 0,060 (DCI-P3 kabulü, yayımlanmamış)', 'v', 'sony'],
        ['Panel', 'α-Si TFT aktif matris LCD; çift katmanlı, yansıma önleyici', 'r', 'sony'],
        ['Görüntü alanı', '30,5 inç, 685,7 × 361,6 mm', 'r', 'sonypdf'],
        ['Çözünürlük', '4096 × 2160, 17:9', 'r', 'sonypdf'],
        ['Tepe parlaklık', '4.000 nit (%10 pencere), 1.000 nit (tam beyaz)', 'r', 'sony'],
        ['Kontrast', '1.000.000:1 (HX310’dan alındı; HX3110 için yayımlanmamış)', 'v', 'hx310'],
        ['Simüle edilen siyah', '0,001 nit', 'v', 'hx310'],
        ['Rec.709 kapsaması', '%100', 'r', 'sony'],
        ['Renk uzayları', 'BT.2020, BT.709, EBU, SMPTE-C, DCI-P3, S-Gamut3, S-Gamut3.Cine', 'r', 'sony'],
        ['EOTF', '2.2, 2.4, 2.6, CRT, 2.4 (HDR), S-Log3, PQ, HLG', 'r', 'sony'],
        ['Fabrika D65 beyazı', 'x 0,3067 y 0,3180 (standart D65’ten −0,006 / −0,011)', 'r', 'sonyman'],
        ['Öbür beyaz ayarları', 'D93, D60 ve D50’de de aynı ofset var; DCI’da yok', 'r', 'sonyman'],
        ['Renk alanı ve ışık spektrumu', 'HX310 ile aynı', 'r', 'sonyawa'],
        ['Sony’nin sonraki beyaz önerisi', 'x 0,3067 y 0,3205 (HX310 için yayımlandı; HX3110 için de geçerli sayılıyor)', 'r', 'sonycm'],
        ['Renk sıcaklığı', 'D50, D60, D65, D93, DCI, 10 kullanıcı ayarı', 'r', 'sony'],
        ['Görüş açısı', '89° her yönde (kontrast 10:1 üstü)', 'r', 'sony'],
        ['Yansıma', '%1,1 (XMP310’un değeri kullanıldı; bu model için yayımlanmamış)', 'v', 'fsitech'],
        ['Kendi araçları', 'Dalga formu, vektörskop, renk skalası göstergesi, false color, kullanıcı LUT’u, çoklu görüntü', 'r', 'sonyman']
      ]
    },
    {
      id: 'cg1', maker: 'EIZO', name: 'ColorEdge PROMINENCE CG1', panel: 'IPS LCD', diag: 30.5,
      px: [4096, 2160], mm: [685.7, 361.6], maxNits: 1000,
      black: { type: 'fixed', nits: 0.001, cr: 1e6 }, abl: null,
      reflect: 0.011, def: DEF,
      native: { xy: [[0.680, 0.320], [0.265, 0.690], [0.150, 0.060]],
        text: 'EIZO, Native’i seçilebilir renk alanları arasında sayıyor ama koordinat vermiyor. DCI-P3 kapsaması %100 yazdığı için P3 noktaları kabul edildi. Rec.709 görüntü bu ayarda olduğundan doygun çıkar.' },
      gamuts: ['709', 'ebu', 'smptec', 'p3', '2020', 'adobe'], eotfs: ['2.2', '2.4', '2.6', '1886'], whites: ['D65', 'DCI'],
      lead: 'Görüntü Rec.709 hedefinde durur: nötr beyaz, çok derin siyah. Kare ne kadar parlak olursa olsun parlaklık düşmez.',
      points: [
        ['Renk', 'BT.709 ön ayarının yanında BT.709 Clipping modu var: BT.2020 görüntüyü 709 sınırında keserek HDTV’de nasıl görüneceğini gösterir. Kaynak zaten 709 ise bu mod bir şey değiştirmez.'],
        ['Siyah', '1.000 nit ve 1.000.000:1 birlikte 0,001 nit eder. SDR’de arka ışık kısılırsa siyah daha da iner; EIZO bunu yayımlamadığı için üst sınır kullanıldı.'],
        ['Parlaklık', 'EIZO, bu panelde bölgesel karartma ve parlaklık sınırlayıcı (ABL) olmadığını söylüyor: karanlık karede parlak bir nokta, çevresindeki siyahı kaldırmaz.'],
        ['Kadraj', 'Panel 17:9. UHD (3840) görüntüde iki yanda 128’er piksel boş kalır; oynatıcı bu boşluğu gösterir. Tam ekranda boşluk gösterilmez.']
      ],
      spec: [
        ['Native kip', 'Var (seçilebilir renk alanı)', 'r', 'cg1pdf'],
        ['Native renk noktaları (xy)', 'K 0,680 0,320; Y 0,265 0,690; M 0,150 0,060 (DCI-P3 kabulü, yayımlanmamış)', 'v', 'cg1pdf'],
        ['Panel', 'IPS, geniş gamut LED arka ışık', 'r', 'cg1pdf'],
        ['Görüntü alanı', '30,5 inç, 685,7 × 361,6 mm', 'r', 'cg1'],
        ['Çözünürlük', '4096 × 2160, 17:9', 'r', 'cg1'],
        ['Parlaklık', '1.000 nit (tipik), ABL yok, bölgesel karartma yok', 'r', 'cg1'],
        ['Kontrast', '1.000.000:1 (tipik)', 'r', 'cg1pdf'],
        ['Simüle edilen siyah', '0,001 nit (1.000 nit ÷ 1.000.000)', 'h', 'cg1pdf'],
        ['DCI-P3 kapsaması', '%100 (veri sayfası), %98 (duyuru); EIZO’nun iki kaynağı çelişiyor', 'r', 'cg1news'],
        ['Rec.709 ön ayarı', '100 nit, D65, gamma 2.4 (kardeş model CG2700S’in kılavuzundan)', 'v', 'cg27s'],
        ['Beyaz noktası seçenekleri', 'D65, D65 (CRT), D50, DCI, Native, kullanıcı; simülasyon standart D65’i kullanır', 'r', 'cg1pdf'],
        ['D65 (CRT) değeri', 'Yayımlanmamış; simülasyonda yok', 'v', 'cg1pdf'],
        ['Ön ayarlar', 'BT.709, BT.2020, DCI-P3, PQ_THEATER, PQ_DCI-P3, PQ_BT.2100, HLG_BT.2100, Calibration, SYNC_SIGNAL', 'r', 'cg1pdf'],
        ['Tepki süresi', '12 ms (griden griye)', 'r', 'cg1'],
        ['Görüş açısı', '178° / 178°', 'r', 'cg1'],
        ['Yansıma', '%1,1 (XMP310’un değeri kullanıldı; bu model için yayımlanmamış)', 'v', 'fsitech'],
        ['Kendi araçları', 'Dahili kalibrasyon sensörü, 24 bit LUT, 3D LUT, homojenlik düzeltme (DUE), gamut ve parlaklık uyarısı', 'r', 'cg1pdf']
      ]
    },
    {
      id: 'cg2700x', maker: 'EIZO', name: 'ColorEdge CG2700X', panel: 'IPS LCD', diag: 27,
      px: [3840, 2160], mm: [596.2, 335.3], maxNits: 500,
      black: { type: 'ratio', cr: 1350 }, abl: null,
      reflect: 0.011, def: Object.assign({ due: 'uni' }, DEF),
      due: [{ id: 'uni', name: 'Homojenlik öncelikli', cr: 1350 }, { id: 'bri', name: 'Kapalı', cr: 1500 }],
      native: { xy: [[0.6894, 0.3085], [0.2080, 0.7333], [0.1503, 0.0449]],
        text: 'Koordinatlar monitörün kendi EDID verisinden. Rec.709 görüntü bu ayarda olduğundan doygun çıkar: ten kırmızıya kayar, çimen ve yapraklar canlanır.' },
      gamuts: ['709', 'p3', '2020', 'adobe'], eotfs: ['2.2', '2.35', '2.4', '2.6', 'srgb', '1886'], whites: ['D65', 'D50', 'D93'],
      lead: 'Renkler Rec.709 hedefindedir, siyahlar ise koyu griye açılır. Etkisini en çok gece çekimlerinde ve gölgelerde görürsünüz.',
      points: [
        ['Renk', 'BT.709 kapsaması %100. Orta tonlar ve doygun renkler hedefteki yerindedir.'],
        ['Siyah', 'Tek katmanlı IPS panelin siyahı 100 nit’te yaklaşık 0,07 nit’tir. Bağımsız testler 120–139 nit’te 1.352:1 ve 1.387:1 ölçmüş; veri sayfası 1.450:1 diyor. Simülasyon ölçülen değere yakın olan 1.350:1’i kullanır.'],
        ['EOTF', 'Siyah tabanı yüksek olduğu için saf 2.4 ile BT.1886 burada belirgin ayrışır: BT.1886 seçince gölge detayı açılır.']
      ],
      spec: [
        ['Native kip', 'Var: LCD panelin özgün renk alanı', 'r', 'cg27man'],
        ['Native renk noktaları (xy)', 'K 0,689 0,309; Y 0,208 0,733; M 0,150 0,045 (monitörün EDID verisi)', 'r', 'edid'],
        ['Panel', 'IPS, geniş gamut', 'r', 'cg27'],
        ['Görüntü alanı', '27 inç, 596,2 × 335,3 mm', 'r', 'cg27man'],
        ['Çözünürlük', '3840 × 2160, 16:9', 'r', 'cg27'],
        ['Parlaklık', '500 nit (tipik), önerilen 120 nit', 'r', 'cg27'],
        ['Kontrast, üretici', '1.450:1', 'r', 'cg27'],
        ['Kontrast, ölçülen', '1.352:1 (120 nit)', 'o', 'guide'],
        ['DUE’nin etkisi', 'Yaklaşık 1.500:1’den 1.350:1’e', 'o', 'prad'],
        ['Parlaklık homojenliği', 'En fazla %3 fark', 'o', 'dcw'],
        ['Kapsama', 'Rec.709 %100, EBU %100, SMPTE-C %100, Adobe RGB %99, DCI-P3 %98', 'r', 'cg27'],
        ['Rec.709 ön ayarı', '100 nit, D65, gamma 2.4', 'r', 'cg27man'],
        ['Gamma seçenekleri', '1.6–2.7, sRGB, EBU (2.35), PQ, HLG', 'r', 'cg27man'],
        ['Tepki süresi', '13 ms (griden griye)', 'r', 'cg27'],
        ['Yansıma', '%1,1 (XMP310’un değeri kullanıldı; bu model için yayımlanmamış)', 'v', 'fsitech'],
        ['Kendi araçları', 'Dahili kalibrasyon sensörü, 16 bit LUT, BT.709 gamut uyarısı, parlaklık uyarısı, üç işaretleyici', 'r', 'cg27man']
      ]
    },
    {
      id: 'xmp310', maker: 'Flanders Scientific', name: 'XMP310', panel: 'QD-OLED', diag: 31.5,
      px: [3840, 2160], mm: [697.4, 392.3], maxNits: 1000,
      black: { type: 'fixed', nits: 0.00067, cr: 1.5e6 },
      abl: { win: 18, peak: 1000, full: 250 },
      reflect: 0.011, def: DEF,
      native: { xy: [[0.6835, 0.3046], [0.2441, 0.7089], [0.1435, 0.0556]],
        text: 'FSI koordinat yayımlamadığı için aynı boyda QD-OLED kullanan modellerin değerleri kabul edildi. Rec.709 görüntü bu ayarda olduğundan doygun çıkar: açık maviler camgöbeğine, ten kırmızıya döner.' },
      gamuts: ['709', 'p3', '2020'], eotfs: ['2.2', '2.4', '2.6', '1886'], whites: ['D65', 'DCI'],
      lead: 'Siyahlar tam koyu, renkler Rec.709 hedefindedir. OLED’de her piksel kendi ışığını kıstığı için siyah, parlaklık ayarından etkilenmez.',
      points: [
        ['Renk', 'Fabrika ayarı doğrudan Rec709, gamma 2.4 ve video seviyesi 64–940. FSI fabrika beyazının xy değerini yayımlamıyor; standart D65 kabul edildi.'],
        ['Siyah', 'Yayımlanan değer yaklaşık 0,00067 nit.'],
        ['Parlaklık sınırı', 'Tam beyazda 250 nit verir. 100 nit SDR’de sınırlayıcı (ABL) devreye girmez; parlaklığı 250 nit’in üstüne alıp %100 beyaz pencere açarsanız düşüşü burada görürsünüz.'],
        ['Oda ışığı', 'Yayımlanmış yansıma oranı %1,1. 10 lüks ortamda bile camdan dönen ışık, panelin kendi siyahının yaklaşık 50 katıdır.']
      ],
      spec: [
        ['Native kip', 'Var (panel native gamut)', 'r', 'fsimat'],
        ['Native renk noktaları (xy)', 'K 0,684 0,305; Y 0,244 0,709; M 0,144 0,056 (aynı boyda QD-OLED kullanan ASUS ve Gigabyte modellerinin EDID verisi)', 'v', 'edidqd'],
        ['Panel', 'QD-OLED', 'r', 'fsi'],
        ['Görüntü alanı', '31,5 inç, 697 × 392 mm (köşegenden hesap)', 'h', 'fsi'],
        ['Çözünürlük', '3840 × 2160, 16:9', 'r', 'fsi'],
        ['Tepe parlaklık', 'Yaklaşık 1.000 nit (L18), 250 nit (tam ekran)', 'r', 'fsi'],
        ['Siyah', 'Yaklaşık 0,00067 nit', 'r', 'fsitech'],
        ['Kontrast', 'Yaklaşık 1.500.000:1', 'r', 'fsitech'],
        ['Kapsama', 'P3’ün tamamı, Rec.2020’nin %80’inden fazlası', 'r', 'fsitech'],
        ['Rec.709 fabrika ayarı', 'Rec709, gamma 2.4, video 64–940, parlaklık modu 100', 'r', 'fsiman'],
        ['Fabrika beyazı', 'Standart D65 kabul edildi; xy değeri yayımlanmamış', 'v', 'fsiman'],
        ['ABL kipleri', 'Global ve Highlights (oynatıcı Global’i simüle eder)', 'r', 'fsiabl'],
        ['Yansıma', '%1,1 (SCI)', 'r', 'fsitech'],
        ['Görüş açısı', '60°’de renk kayması 0,006 Δu’v’ altında (CIE 1976)', 'r', 'fsitech'],
        ['Kendi araçları', 'Dalga formu, vektörskop, LUM Coloring, Mono, Blue/Red/Green Only, AutoCal, 3D LUT', 'r', 'fsiman']
      ]
    }
  ];

  const NAMES = {
    gamut: { '709': 'BT.709', ebu: 'EBU', smptec: 'SMPTE-C', p3: 'DCI-P3', '2020': 'BT.2020', adobe: 'Adobe RGB', native: 'Native (panelin kendisi)' },
    eotf: { '2.2': 'Gamma 2.2', '2.35': 'EBU (2.35)', '2.4': 'Gamma 2.4', '2.6': 'Gamma 2.6', srgb: 'sRGB', '1886': 'BT.1886 (kalibrasyon hedefi)' },
    white: { D65: 'D65 (standart)', D65S: 'D65 (Sony ofsetli, fabrika)', D65R: 'D65 (Sony’nin sonraki önerisi)', D60S: 'D60 (Sony ofsetli)', D50S: 'D50 (Sony ofsetli)', D93S: 'D93 (Sony ofsetli)', D50: 'D50', D60: 'D60', D93: 'D93', DCI: 'DCI' },
    kind: { r: 'Üretici', o: 'Ölçüm', h: 'Hesap', v: 'Varsayım' }
  };
  const api = { MONITORS, SRC, NAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root.MP = root.MP || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
