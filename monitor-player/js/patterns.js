/* Yerleşik kaynaklar: hareketli gece sahnesi ve ölçüm desenleri. Hepsi 1920×1080, tam aralık kod değeri. */
(function () {
  'use strict';
  const W = 1920, H = 1080;
  const g = (c, v) => { const k = Math.round(v * 255); c.fillStyle = `rgb(${k},${k},${k})`; };
  const make = f => { const c = document.createElement('canvas'); c.width = W; c.height = H; f(c.getContext('2d')); return c; };
  function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }

  // --- Gece sahnesi: siyaha yakın duvarlar, neon, sokak lambası, ıslak zemin ---
  let bg;
  const signs = [[1236, 300, 74, 250, '#ff2d3c', 'OTEL'], [418, 402, 62, 196, '#19c8ff', 'BAR'], [1530, 470, 60, 170, '#ffb21a', 'KAFE']];
  function city() {
    return make(c => {
      const r = rng(7), sky = c.createLinearGradient(0, 0, 0, 700);
      sky.addColorStop(0, '#05070d'); sky.addColorStop(.7, '#121a2b'); sky.addColorStop(1, '#2a2f3d');
      c.fillStyle = sky; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(220,230,255,${r() * .5})`; c.fillRect(r() * W, r() * 420, 1.6, 1.6); }
      const m = c.createRadialGradient(960, 190, 20, 960, 190, 330);
      m.addColorStop(0, 'rgba(190,205,235,.35)'); m.addColorStop(1, 'rgba(190,205,235,0)'); c.fillStyle = m; c.fillRect(500, 0, 920, 560);
      c.fillStyle = '#e9ecf0'; c.beginPath(); c.arc(960, 190, 46, 0, 7); c.fill();
      c.fillStyle = 'rgba(150,160,180,.35)'; for (const [x, y, q] of [[945, 178, 12], [975, 205, 9], [968, 170, 6]]) { c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); }
      for (let i = 0; i < 26; i++) { const h = 90 + r() * 210; c.fillStyle = `rgb(${14 + r() * 8},${18 + r() * 8},${29 + r() * 9})`; c.fillRect(i * 76 - 10, 720 - h, 80, h); }
      // Yakın binalar: %2–6 sinyal, tuğla dokusu yalnız iyi siyahta seçilir
      for (const [x, w, top, dir] of [[-20, 560, 120, 1], [1290, 660, 90, -1], [560, 170, 380, 1], [1110, 200, 330, -1]]) {
        const b = c.createLinearGradient(x, 0, x + w, 0), a = ['#07080a', '#14161b'];
        b.addColorStop(0, a[dir > 0 ? 0 : 1]); b.addColorStop(1, a[dir > 0 ? 1 : 0]); c.fillStyle = b; c.fillRect(x, top, w, 760 - top);
        for (let y = top + 6; y < 760; y += 13) for (let q = x + ((y / 13 | 0) % 2) * 16; q < x + w - 8; q += 32) {
          if (r() < .55) { c.fillStyle = `rgba(${r() < .5 ? '255,235,215' : '0,0,0'},${.012 + r() * .03})`; c.fillRect(q, y, 29, 10); }
        }
        for (let y = top + 46; y < 660; y += 84) for (let q = x + 40; q < x + w - 60; q += 88) {
          const on = r();
          c.fillStyle = on < .16 ? '#e8b265' : on < .22 ? '#9fc3dd' : '#050607'; c.fillRect(q, y, 36, 52);
          if (on < .22) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(q + 16, y, 3, 52); c.fillRect(q, y + 24, 36, 3); }
        }
      }
      for (const [x, y, w, h] of signs) { c.fillStyle = '#060608'; c.fillRect(x - 30, y - 22, w + 60, h + 44); }
      const s = c.createLinearGradient(0, 750, 0, H); s.addColorStop(0, '#17191e'); s.addColorStop(1, '#08090b');
      c.fillStyle = s; c.fillRect(0, 750, W, H - 750);
      c.fillStyle = '#1f2127'; c.fillRect(0, 750, W, 9);
    });
  }
  function night(c, t) {
    bg = bg || city(); c.globalCompositeOperation = 'source-over'; c.drawImage(bg, 0, 0);
    c.globalCompositeOperation = 'lighter';
    signs.forEach(([x, y, w, h, col, txt], i) => {
      const f = i === 1 && (Math.sin(t * 23) + Math.sin(t * 7.3) > 1.35) ? .25 : .92 + .08 * Math.sin(t * 9 + i);
      const cx = x + w / 2, cy = y + h / 2, q = c.createRadialGradient(cx, cy, 10, cx, cy, 330);
      q.addColorStop(0, col); q.addColorStop(1, '#000'); c.globalAlpha = .28 * f; c.fillStyle = q; c.fillRect(cx - 330, cy - 330, 660, 660);
      c.globalAlpha = f; c.strokeStyle = col; c.lineWidth = 6; c.strokeRect(x, y, w, h);
      c.fillStyle = col; c.font = '700 44px "Barlow Semi Condensed",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const n = txt.length; [...txt].forEach((ch, k) => c.fillText(ch, cx, y + h * (k + .5) / n));
      for (let k = 0; k < 16; k++) {                         // ıslak zeminde yansıma
        const yy = 775 + k * 18, ww = w * (.7 + .5 * Math.sin(t * 1.7 + k * 1.3 + i)) + k * 3;
        c.globalAlpha = f * .34 * (1 - k / 17); c.fillRect(cx - ww / 2, yy, ww, 9);
      }
    });
    // Sokak lambası ve altındaki kişi
    c.globalAlpha = 1; let q = c.createRadialGradient(800, 452, 4, 800, 560, 420);
    q.addColorStop(0, 'rgba(255,214,150,.75)'); q.addColorStop(.35, 'rgba(150,110,62,.22)'); q.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = q; c.beginPath(); c.moveTo(786, 452); c.lineTo(814, 452); c.lineTo(1010, 860); c.lineTo(590, 860); c.fill();
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#0c0d10'; c.fillRect(796, 440, 8, 400); c.fillRect(780, 432, 40, 12); c.fillStyle = '#fff6e2'; c.fillRect(784, 444, 32, 9);
    const px = 700 + Math.sin(t * .35) * 34, bob = Math.sin(t * 3.2) * 2;
    c.save(); c.translate(px, 838 + bob);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.ellipse(0, 4, 62, 9, 0, 0, 7); c.fill();
    c.fillStyle = '#17120f'; c.beginPath(); c.moveTo(-30, 0); c.quadraticCurveTo(-36, -120, -17, -166); c.lineTo(17, -166); c.quadraticCurveTo(38, -110, 32, 0); c.fill();
    c.fillStyle = '#6b4a36'; c.beginPath(); c.moveTo(6, -164); c.lineTo(17, -166); c.quadraticCurveTo(38, -110, 32, 0); c.lineTo(20, 0); c.quadraticCurveTo(24, -100, 6, -164); c.fill();
    c.fillStyle = '#c98d6a'; c.beginPath(); c.arc(2, -184, 17, 0, 7); c.fill(); c.fillStyle = '#4a2f22'; c.beginPath(); c.arc(-4, -187, 17, 1.4, 5.2); c.fill();
    c.fillStyle = '#a3121c'; c.beginPath(); c.arc(4, -214, 84, Math.PI, 0); c.quadraticCurveTo(60, -226, 32, -214); c.quadraticCurveTo(4, -228, -24, -214); c.quadraticCurveTo(-52, -226, -80, -214); c.fill();
    c.fillStyle = 'rgba(255,170,130,.32)'; c.beginPath(); c.arc(4, -214, 84, -1.25, 0); c.lineTo(48, -222); c.quadraticCurveTo(52, -262, 30, -294); c.fill();
    c.restore();
    // Geçen araba
    const x = ((t * 210) % 2700) - 380;
    c.fillStyle = '#0a0b0e'; c.beginPath(); c.moveTo(x, 930); c.lineTo(x + 8, 892); c.lineTo(x + 70, 880); c.lineTo(x + 112, 846); c.lineTo(x + 220, 846); c.lineTo(x + 266, 882); c.lineTo(x + 330, 894); c.lineTo(x + 336, 930); c.fill();
    c.fillStyle = '#1d232b'; c.beginPath(); c.moveTo(x + 84, 880); c.lineTo(x + 118, 852); c.lineTo(x + 214, 852); c.lineTo(x + 250, 882); c.fill();
    c.fillStyle = '#020203'; for (const k of [66, 270]) { c.beginPath(); c.arc(x + k, 930, 25, 0, 7); c.fill(); }
    c.globalCompositeOperation = 'lighter'; q = c.createLinearGradient(x + 332, 0, x + 800, 0); q.addColorStop(0, 'rgba(255,240,205,.6)'); q.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = q; c.beginPath(); c.moveTo(x + 332, 900); c.lineTo(x + 800, 868); c.lineTo(x + 800, 1010); c.lineTo(x + 332, 912); c.fill();
    c.fillStyle = '#fff'; c.fillRect(x + 326, 899, 9, 11); c.fillStyle = '#e01414'; c.fillRect(x, 899, 8, 13);
    c.globalCompositeOperation = 'source-over';
  }

  // --- Ölçüm desenleri ---
  const label = (c, s, x, y, v) => { g(c, v === undefined ? .55 : v); c.font = '500 26px "Barlow",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y); };
  const bars = c => {
    const q = .75, col = [[q, q, q], [q, q, 0], [0, q, q], [0, q, 0], [q, 0, q], [q, 0, 0], [0, 0, q]], rgb = a => `rgb(${a.map(x => Math.round(x * 255))})`;
    g(c, .4); c.fillRect(0, 0, W, 630); col.forEach((a, i) => { c.fillStyle = rgb(a); c.fillRect(240 + Math.round(i * 1440 / 7), 0, Math.ceil(1440 / 7), 630); });
    const strip = (y, h, l) => l.reduce((x, [w, f]) => { c.fillStyle = f; c.fillRect(x, y, w + 1, h); return x + w; }, 0);
    strip(630, 90, [[240, '#0ff'], [206, '#fff'], [1234, '#bfbfbf'], [240, '#00f']]);
    const ramp = c.createLinearGradient(446, 0, 1680, 0); ramp.addColorStop(0, '#000'); ramp.addColorStop(1, '#fff');
    strip(720, 90, [[240, '#ff0'], [206, '#000'], [1234, ramp], [240, '#f00']]);
    const k = v => `rgb(${[v, v, v].map(x => Math.round(x * 255))})`;
    strip(810, 270, [[240, k(.15)], [309, '#000'], [411, '#fff'], [171, '#000'], [69, '#000'], [68, '#000'], [69, k(.02)], [68, '#000'], [69, k(.04)], [206, '#000'], [240, k(.15)]]);
  };
  const near = c => {
    g(c, 0); c.fillRect(0, 0, W, H);
    for (let i = 0; i < 20; i++) {                             // 0..19 kod (8 bit), ~%0–7,5
      const x = 160 + (i % 5) * 330, y = 90 + (i / 5 | 0) * 230; c.fillStyle = `rgb(${i},${i},${i})`; c.fillRect(x, y, 280, 170);
      label(c, '%' + (i / 2.55).toLocaleString('tr-TR', { maximumFractionDigits: 1 }), x + 140, y + 194, .28);
    }
  };
  const grey = c => {
    const r = c.createLinearGradient(0, 0, W, 0); r.addColorStop(0, '#000'); r.addColorStop(1, '#fff'); c.fillStyle = r; c.fillRect(0, 0, W, 360);
    for (let i = 0; i < 21; i++) { g(c, i / 20); c.fillRect(Math.round(i * W / 21), 360, 93, 360); }
    for (let i = 0; i < 11; i++) { g(c, i / 100); c.fillRect(Math.round(i * W / 11), 720, 176, 360); label(c, '%' + i, (i + .5) * W / 11, 1040, .4); }
  };
  const window_ = pct => c => {
    g(c, 0); c.fillRect(0, 0, W, H); const s = Math.sqrt(pct / 100), w = Math.round(W * s), h = Math.round(H * s); g(c, 1); c.fillRect((W - w) / 2, (H - h) / 2, w, h);
  };
  const gamut = c => {
    g(c, .1); c.fillRect(0, 0, W, H);
    [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 0]].forEach((a, r) => { for (let i = 0; i < 9; i++) {
      const s = i / 8, y = a[0] * .2126 + a[1] * .7152 + a[2] * .0722, m = Math.pow(y, 1 / 2.4); c.fillStyle = `rgb(${a.map(x => Math.round(255 * (m + (x - m) * s)))})`; c.fillRect(60 + i * 200, 45 + r * 165, 196, 161);
    } });
  };
  const checker = c => { for (let i = 0; i < 16; i++) { g(c, (i % 4 + (i / 4 | 0)) % 2); c.fillRect(i % 4 * 480, (i / 4 | 0) * 270, 480, 270); } };

  (window.MP = window.MP || {}).PATTERNS = [
    { id: 'night', name: 'Gece sahnesi (hareketli)', anim: night },
    { id: 'near', name: 'Siyaha yakın basamaklar', draw: near },
    { id: 'bars', name: 'HD renk çubukları ve PLUGE', draw: bars },
    { id: 'grey', name: 'Gri skala', draw: grey },
    { id: 'gamut', name: 'Rec.709 doygunluk basamakları', draw: gamut },
    { id: 'win10', name: 'Beyaz pencere %10', draw: window_(10) },
    { id: 'win100', name: 'Tam beyaz %100', draw: window_(100) },
    { id: 'check', name: 'Dama (ANSI 4×4)', draw: checker }
  ];
  window.MP.PAT_SIZE = [W, H];
})();
