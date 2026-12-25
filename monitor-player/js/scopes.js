/* Dalga formu, vektörskop, CIE 1931. Girdi: Renderer.signal() çıktısı (R'G'B', alttan üste). */
(function () {
  'use strict';
  const M = MP.model, INK = 'rgba(255,255,255,.62)', GRID = 'rgba(255,255,255,.16)';
  function prep(cv) {
    const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); c.font = '13px Barlow,Arial,sans-serif'; c.textBaseline = 'middle'; c.lineWidth = 1;
    return [c, w, h];
  }
  const line = (c, x0, y0, x1, y1) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  const txt = (c, s, x, y, al) => { c.fillStyle = INK; c.textAlign = al || 'left'; c.fillText(s, x, y); };

  /* parade: R|G|B yan yana; luma: tek iz. Ölçek: yüzde sinyal, sağda seçili monitörün o sinyalde verdiği nit. */
  function waveform(cv, px, w, h, mode, nits) {
    const [c, W, H] = prep(cv), L = 34, Rr = 50, T = 10, B = 10, iw = W - L - Rr, ih = H - T - B, y = v => T + (1 - v) * ih;
    c.strokeStyle = GRID;
    for (const v of [0, .25, .5, .75, 1]) { line(c, L, y(v), W - Rr, y(v)); txt(c, '' + v * 100, L - 6, y(v), 'right'); txt(c, nits(v), W - Rr + 6, y(v)); }
    const im = c.createImageData(Math.max(1, Math.round(iw)), Math.max(1, Math.round(ih) + 1)), D = im.data, IW = im.width, IH = im.height;
    const acc = new Float32Array(IW * IH * 3), k = mode === 'parade' ? 3 : 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const o = (j * w + i) * 4;
      for (let q = 0; q < k; q++) {
        const v = k === 3 ? px[o + q] / 255 : (px[o] * .2126 + px[o + 1] * .7152 + px[o + 2] * .0722) / 255;
        const X = Math.min(IW - 1, Math.floor((q + (i + .5) / w) * IW / k)), a = (Math.round((1 - v) * (IH - 1)) * IW + X) * 3;
        if (k === 3) { acc[a + q] += 1; acc[a + (q + 1) % 3] += .3; acc[a + (q + 2) % 3] += .3; } else { acc[a] += .9; acc[a + 1] += .9; acc[a + 2] += .9; }
      }
    }
    const gain = 26 * IW / (w * k) * 3;
    for (let i = 0; i < IW * IH; i++) { const m = Math.max(acc[i * 3], acc[i * 3 + 1], acc[i * 3 + 2]); if (m) { for (let q = 0; q < 3; q++) D[i * 4 + q] = 255 * acc[i * 3 + q] / m; D[i * 4 + 3] = Math.min(255, 40 + m * gain); } }
    const t = document.createElement('canvas'); t.width = IW; t.height = IH; t.getContext('2d').putImageData(im, 0, 0); c.drawImage(t, L, T, iw, ih);
  }

  const cc = (r, g, b) => { const y = .2126 * r + .7152 * g + .0722 * b; return [(b - y) / 1.8556, (r - y) / 1.5748]; };
  function vectorscope(cv, px, w, h) {
    const [c, W, H] = prep(cv), R = Math.min(W, H) / 2 - 8, cx = W / 2, cy = H / 2, S = R / .56;
    c.strokeStyle = GRID; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke(); line(c, cx - R, cy, cx + R, cy); line(c, cx, cy - R, cx, cy + R);
    const a = 123 * Math.PI / 180; c.strokeStyle = 'rgba(255,255,255,.3)'; line(c, cx, cy, cx + Math.cos(a) * R, cy - Math.sin(a) * R);
    for (let i = 0; i < w * h; i += 2) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], [u, v] = cc(r / 255, g / 255, b / 255);
      c.fillStyle = `rgba(${90 + r * .65},${90 + g * .65},${90 + b * .65},.28)`; c.fillRect(cx + u * S - .75, cy - v * S - .75, 1.5, 1.5);
    }
    c.strokeStyle = INK;
    for (const [n, r, g, b] of [['R', 1, 0, 0], ['Y', 1, 1, 0], ['G', 0, 1, 0], ['C', 0, 1, 1], ['B', 0, 0, 1], ['M', 1, 0, 1]]) {
      const [u, v] = cc(r * .75, g * .75, b * .75), x = cx + u * S, y = cy - v * S; c.strokeRect(x - 5, y - 5, 10, 10); txt(c, n, x + 9, y);
    }
  }

  const LOCUS = [[.1741, .005], [.1714, .0051], [.1644, .0109], [.144, .0297], [.1241, .0578], [.0913, .1327], [.0454, .295], [.0082, .5384], [.0139, .7502], [.0743, .8338], [.1547, .8059], [.2296, .7543], [.3016, .6923], [.3731, .6245], [.4441, .5547], [.5125, .4866], [.5752, .4242], [.627, .3725], [.6658, .334], [.6915, .3083], [.714, .2859], [.7347, .2653]];
  function cie(cv, px, w, h, p, gamut) {
    const [c, W, H] = prep(cv), s = Math.min((W - 30) / .76, (H - 24) / .87), ox = (W - .76 * s) / 2, X = x => ox + x * s, Y = y => H - 14 - y * s;
    const poly = (a, st, d) => { c.strokeStyle = st; c.setLineDash(d || []); c.beginPath(); a.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](X(q[0]), Y(q[1]))); c.closePath(); c.stroke(); c.setLineDash([]); };
    poly(LOCUS, 'rgba(255,255,255,.3)');
    for (let i = 0; i < w * h; i += 3) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2]; if (r + g + b < 60) continue;
      const q = M.light(p, [r / 255, g / 255, b / 255]).xy; c.fillStyle = `rgba(${90 + r * .65},${90 + g * .65},${90 + b * .65},.35)`; c.fillRect(X(q[0]) - .75, Y(q[1]) - .75, 1.5, 1.5);
    }
    poly(M.PRIMARIES['709'], 'rgba(255,255,255,.9)'); txt(c, 'Rec.709', X(.30) + 8, Y(.60) - 8);
    if (gamut !== '709') { poly(M.PRIMARIES[gamut], INK, [5, 4]); }
    c.strokeStyle = '#fff'; c.beginPath(); c.arc(X(.3127), Y(.329), 4, 0, 7); c.stroke(); txt(c, 'D65', X(.3127) + 9, Y(.329) + 9);
  }
  MP.scopes = { waveform, vectorscope, cie };
})();
