/* Renk modeli: sinyal (R'G'B' 0..1) -> monitörün camından çıkan ışık (cd/m²) -> izleyicinin ekranı.
   DOM'a dokunmaz; tarayıcıda window.MP.model, Node'da require() ile kullanılır.
   Aynı matematik renderer.js içindeki GLSL'de de var; test/browser.test.js ikisini karşılaştırır. */
(function (root) {
  'use strict';

  const PRIMARIES = {
    '709':  [[0.640, 0.330], [0.300, 0.600], [0.150, 0.060]],
    'ebu':  [[0.640, 0.330], [0.290, 0.600], [0.150, 0.060]],
    'smptec': [[0.630, 0.340], [0.310, 0.595], [0.155, 0.070]],
    'p3':   [[0.680, 0.320], [0.265, 0.690], [0.150, 0.060]],
    '2020': [[0.708, 0.292], [0.170, 0.797], [0.131, 0.046]],
    'adobe': [[0.640, 0.330], [0.210, 0.710], [0.150, 0.060]]
  };
  const WHITES = {
    D65: [0.3127, 0.3290], D60: [0.32168, 0.33767], D50: [0.3457, 0.3585],
    D93: [0.2831, 0.2971], DCI: [0.3140, 0.3510]
  };

  // --- 3x3 matris yardımcıları (satır öncelikli) ---
  const mul = (a, b) => a.map(r => [0, 1, 2].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
  const mulV = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
  function inv(m) {
    const [[a, b, c], [d, e, f], [g, h, i]] = m;
    const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
    return [[A, -(b * i - c * h), b * f - c * e], [B, a * i - c * g, -(a * f - c * d)], [C, -(a * h - b * g), a * e - b * d]]
      .map(r => r.map(x => x / det));
  }
  const xyToXYZ = ([x, y]) => [x / y, 1, (1 - x - y) / y];

  function rgbToXYZ(gamut, white) {
    const c = PRIMARIES[gamut].map(xyToXYZ);
    const m = [0, 1, 2].map(i => [c[0][i], c[1][i], c[2][i]]);
    const s = mulV(inv(m), xyToXYZ(WHITES[white]));
    return m.map(r => r.map((x, j) => x * s[j]));
  }

  // --- Transfer fonksiyonları ---
  const srgbDec = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  const srgbEnc = l => l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;

  /* EOTF seçenekleri. '1886': ITU-R BT.1886, siyah seviyesini sinyale dağıtır.
     Güç eğrilerinde panelin siyah tabanı eğrinin altına eklenir. */
  function eotfParams(id, Lw, Lb) {
    if (id === '1886') {
      const w = Math.pow(Lw, 1 / 2.4), k = Math.pow(Lb, 1 / 2.4);
      return { kind: 1, g: 2.4, a: Math.pow(w - k, 2.4), b: k / (w - k), Lw, Lb };
    }
    if (id === 'srgb') return { kind: 2, g: 2.4, a: 0, b: 0, Lw, Lb };
    return { kind: 0, g: parseFloat(id), a: 0, b: 0, Lw, Lb };
  }
  function eotf(p, v) {
    if (p.kind === 1) return p.a * Math.pow(Math.max(v + p.b, 0), p.g);
    const f = p.kind === 2 ? srgbDec(v) : Math.pow(v, p.g);
    return (p.Lw - p.Lb) * f + p.Lb;
  }

  // --- Panel davranışı ---
  function contrastOf(mon, set) {
    const o = mon.due && mon.due.find(d => d.id === set.due);
    return o ? o.cr : mon.black.cr;
  }
  /* 'ratio': arka ışık kısıldıkça siyah da iner (tek katmanlı LCD, ölçümle uyumlu).
     'fixed': siyah, parlaklık ayarından bağımsız. */
  function blackOf(mon, set) {
    return mon.black.type === 'ratio' ? set.lw / contrastOf(mon, set) : mon.black.nits;
  }
  /* ABL: iki yayımlanmış nokta (pencere %, nit) arasında log-log ara değer. apl: 0..100 */
  function ablLimit(mon, apl) {
    if (!mon.abl) return mon.maxNits;
    const { win, peak, full } = mon.abl;
    if (apl <= win) return peak;
    const s = Math.log(peak / full) / Math.log(100 / win);
    return peak * Math.pow(Math.min(apl, 100) / win, -s);
  }

  /* Bir monitör + ayar için shader'a ve ölçere giden bütün sayılar. */
  function setup(mon, set, env, apl) {
    const Lw = Math.min(set.lw, mon.maxNits), Lb = blackOf(mon, set);
    const X = rgbToXYZ(set.gamut, set.white);
    const e = eotfParams(set.eotf, Lw, Lb);
    const refl = env.lux * mon.reflect / Math.PI;
    const abl = Math.min(1, ablLimit(mon, apl || 0) / Lw);
    let H = mul(inv(rgbToXYZ(env.p3 ? 'p3' : '709', 'D65')), X);
    const wmax = Math.max(...mulV(H, [1, 1, 1]));
    if (wmax > 1.0005) H = H.map(r => r.map(x => x / wmax));   // D65 dışı beyaz, kırpılmasın
    // Göreli: monitör beyazı = ekran beyazı. Mutlak: nit karşılığı.
    const scale = (env.mode === 'abs' ? 1 / env.nits : 1 / Lw) * Math.pow(2, env.gain || 0);
    return { Lw, Lb, X, Y: X[1], e, refl, abl, H, scale, hb: env.cr ? 1 / env.cr : 0, hostEotf: env.eotf };
  }

  // Sinyal -> monitörün ışığı
  function light(p, rgb) {
    const L = rgb.map(v => eotf(p.e, Math.min(1, Math.max(0, v))) * p.abl);
    const XYZ = mulV(p.X, L), s = XYZ[0] + XYZ[1] + XYZ[2];
    return { L, Y: XYZ[1] + p.refl, xy: [XYZ[0] / s, XYZ[1] / s] };
  }
  // Monitörün ışığı -> izleyicinin ekranına yazılacak kod değeri (0..1)
  function host(p, rgb) {
    const lin = mulV(p.H, light(p, rgb).L).map(x => (x + p.refl) * p.scale);
    return lin.map(x => {
      x = Math.min(1, Math.max(0, (x - p.hb) / (1 - p.hb)));
      return p.hostEotf === 'srgb' ? srgbEnc(x) : Math.pow(x, 1 / parseFloat(p.hostEotf));
    });
  }
  /* Panelin siyah tabanının altında kalan sinyal: kayıpsız 2,4 eğrisi hangi sinyalde tabana ulaşıyor? */
  const buried = (Lw, Lb) => Math.pow(Lb / Lw, 1 / 2.4);

  const api = { PRIMARIES, WHITES, mul, mulV, inv, rgbToXYZ, srgbDec, srgbEnc, eotfParams, eotf, contrastOf, blackOf, ablLimit, setup, light, host, buried };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MP = root.MP || {}).model = api;
})(typeof window !== 'undefined' ? window : globalThis);
