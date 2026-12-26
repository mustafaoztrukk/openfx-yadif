// node --test monitor-player/test/model.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../js/model.js'), { MONITORS, SRC, NAMES } = require('../js/monitors.js');
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≠ ${b} (±${e})`);
const mon = id => MONITORS.find(m => m.id === id);
const env = { mode: 'rel', nits: 200, cr: 0, eotf: 'srgb', lux: 0, gain: 0, p3: false };

test('Rec.709 → XYZ matrisi bilinen değerleri verir', () => {
  const want = [[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]];
  M.rgbToXYZ('709', 'D65').forEach((r, i) => r.forEach((x, j) => near(x, want[i][j], 2e-4)));
});
test('BT.1886: uçlar Lb ve Lw, ara değer tavsiyedeki formülle aynı', () => {
  const p = M.eotfParams('1886', 100, 0.1);
  near(M.eotf(p, 0), 0.1, 1e-9); near(M.eotf(p, 1), 100, 1e-9);
  const w = 100 ** (1 / 2.4), k = 0.1 ** (1 / 2.4);
  near(M.eotf(p, 0.5), (w - k) ** 2.4 * (0.5 + k / (w - k)) ** 2.4, 1e-9);
  near(M.eotf(M.eotfParams('1886', 100, 0), 0.5), 100 * 0.5 ** 2.4, 1e-9, 'siyah 0 iken saf 2.4');
});
test('sRGB EOTF + sıfır siyah + sRGB ekran = birim dönüşüm', () => {
  const ideal = { ...mon('cg2700x'), black: { type: 'fixed', nits: 0 }, due: null };
  const p = M.setup(ideal, { ...ideal.def, eotf: 'srgb' }, env, 0);
  for (const c of [[0, 0, 0], [1, 1, 1], [0.2, 0.5, 0.8], [1, 0, 0]]) M.host(p, c).forEach((x, i) => near(x, c[i], 1e-4));
});
test('fabrika Rec.709: dört monitör de 100 nit beyaz; Sony’de ofsetli D65, diğerlerinde standart D65', () => {
  for (const m of MONITORS) {
    const p = M.setup(m, m.def, env, 100), w = M.light(p, [1, 1, 1]);
    near(w.Y, 100, 1e-6, m.id); const [x, y] = m.id === 'hx3110' ? [.3127 - .006, .329 - .011] : [.3127, .329]; near(w.xy[0], x, 1e-6); near(w.xy[1], y, 1e-6);
    assert.equal(p.abl, 1, m.id + ' SDR 100 nitte ABL devrede olmamalı');
  }
});
test('siyah seviyeleri', () => {
  const b = id => M.blackOf(mon(id), mon(id).def);
  near(b('cg2700x'), 100 / 1350, 1e-9); near(b('xmp310'), 0.00067, 1e-9); near(b('cg1'), 0.001, 1e-9); near(b('hx3110'), 0.001, 1e-9);
  near(M.blackOf(mon('cg2700x'), { ...mon('cg2700x').def, lw: 120 }), 0.089, 5e-4, 'ölçülen 120 nit / 1352:1');
});
test('ABL yayımlanmış iki noktadan geçer; CG1 sınırlamaz', () => {
  near(M.ablLimit(mon('xmp310'), 18), 1000, 1e-6); near(M.ablLimit(mon('xmp310'), 100), 250, 1e-6);
  near(M.ablLimit(mon('hx3110'), 10), 4000, 1e-6); near(M.ablLimit(mon('hx3110'), 100), 1000, 1e-6);
  near(M.setup(mon('xmp310'), { ...mon('xmp310').def, lw: 400 }, env, 100).abl, 250 / 400, 1e-9);
  assert.equal(M.setup(mon('cg1'), { ...mon('cg1').def, lw: 400 }, env, 100).abl, 1);
});
test('oda ışığı: 10 lüks, %1,1 yansıma', () => {
  near(M.light(M.setup(mon('xmp310'), mon('xmp310').def, { ...env, lux: 10 }, 0), [0, 0, 0]).Y, 0.00067 + 0.11 / Math.PI, 1e-6);
});
test('mutlak kipte nit korunur, D93 beyazı kırpılmaz', () => {
  const m = { ...mon('hx3110'), def: { ...mon('hx3110').def, white: 'D65' } };
  near(M.srgbDec(M.host(M.setup(m, m.def, { ...env, mode: 'abs', nits: 400 }, 0), [1, 1, 1])[1]), 0.25, 1e-4);
  const h = M.host(M.setup(m, { ...m.def, white: 'D93S' }, env, 0), [1, 1, 1]); near(Math.max(...h), 1, 1e-6); assert.ok(h[0] < h[2]);
});
test('CIEDE2000 yayımlanmış test çiftleriyle aynı (Sharma ve ark.)', () => {
  for (const [a, b, d] of [[[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425], [[50, 2.5, 0], [50, 0, -2.5], 4.3065], [[50, 2.5, 0], [73, 25, -18], 27.1492], [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644], [[2.0776, .0795, -1.135], [.9033, -.0636, -.5514], .9082]]) near(M.dE2000(a, b), d, 1e-4);
});
test('native kip: standart D65’te beyaz ve gri değişmez, doygun renk ve ten kayar; kalibre kipte renkler eşleşir', () => {
  for (const m of MONITORS.map(m => ({ ...m, def: { ...m.def, white: 'D65' } }))) {
    const n = M.setup(m, { ...m.def, gamut: 'native' }, env, 0), c = M.setup(m, m.def, env, 0);
    near(M.light(n, [1, 1, 1]).xy[0], .3127, 1e-6); assert.ok(M.deltaE(n, [.5, .5, .5]) < .1);
    assert.ok(M.deltaE(n, [0, 1, 0]) > 5 && M.deltaE(n, [.78, .58, .47]) > 2, m.id); assert.ok(M.deltaE(c, [0, 1, 0]) < .3 && M.deltaE(c, [.78, .58, .47]) < .3, m.id);
  }
});
test('native renk noktaları üreticinin kapsama iddialarıyla tutarlı', () => {
  const uv = ([x, y]) => [4 * x / (12 * y - 2 * x + 3), 9 * y / (12 * y - 2 * x + 3)], area = p => p.reduce((a, q, i) => a + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0) / 2;
  const cover = (S, C) => { let o = S; if (area(C) < 0) C = [...C].reverse(); C.forEach((A, i) => { const B = C[(i + 1) % 3], f = p => (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]), n = [];
    o.forEach((P, j) => { const Q = o[(j + 1) % o.length], u = f(P), v = f(Q); if (u >= 0) n.push(P); if (u * v < 0) n.push(P.map((x, k) => x + u / (u - v) * (Q[k] - x))); }); o = n; }); return Math.abs(area(o) / area(S)) * 100; };
  const cg = mon('cg2700x').native.xy, q = mon('xmp310').native.xy;
  near(cover(M.PRIMARIES.p3, cg), 98, 1, 'EIZO: P3 %98'); near(cover(M.PRIMARIES.adobe, cg), 99, 1.1, 'EIZO: Adobe RGB %99'); assert.ok(cover(M.PRIMARIES['2020'].map(uv), q.map(uv)) > 80, 'FSI: BT.2020 %80 üstü');
});
test('HX3110 ile CG1: fark Sony ofsetinden gelir, beyazda en büyük, saf kırmızıda yok; ofset kapanınca biter', () => {
  for (const gamut of ['709', 'native']) {
    const cg = M.setup(mon('cg1'), { ...mon('cg1').def, gamut }, env, 0), so = white => M.setup(mon('hx3110'), { ...mon('hx3110').def, gamut, white }, env, 0, cg), f = so('D65S');
    near(M.deltaE(f, [1, 1, 1]), 5.7, .1); assert.ok(M.deltaE(f, [.5, .5, .5]) > 3 && M.deltaE(f, [.78, .58, .47]) > 1.5); assert.ok(M.deltaE(f, [1, 0, 0]) < .1);
    const a = M.monLab(f, [1, 1, 1]), b = M.monLab(cg, [1, 1, 1]); assert.ok(a[2] < b[2] && a[1] > b[1], 'Sony daha mavi ve macenta');
    for (const w of ['D65', 'D60', 'D50', 'D93']) { near(M.WHITES[w + 'S'][0], M.WHITES[w][0] - .006, 1e-9); near(M.WHITES[w + 'S'][1], M.WHITES[w][1] - .011, 1e-9); }
    assert.ok(M.deltaE(so('D65R'), [1, 1, 1]) < 5); assert.ok(M.deltaE(so('D65'), [1, 1, 1]) < .01);
  }
});
test('ortak tepe payı: ofsetli beyaz kırpılmaz ve ekranların parlaklık oranı korunur', () => {
  const s = mon('hx3110'), c = mon('cg1'), head = M.peakOf(s, s.def, false), e = { ...env, head }, Y = p => { const l = M.host(p, [1, 1, 1]).map(M.srgbDec); return .2126 * l[0] + .7152 * l[1] + .0722 * l[2]; };
  assert.ok(head > 1.05); near(Math.max(...M.host(M.setup(s, s.def, e, 0), [1, 1, 1])), 1, 1e-6); near(Y(M.setup(s, s.def, e, 0)), Y(M.setup(c, c.def, e, 0)), 1e-3);
});
test('farkı büyütme: 1× gerçek görüntüdür, referansın kendisi değişmez', () => {
  const m = mon('cg2700x'), s = { ...m.def, gamut: 'native' }, c = [.5, .4, .35], a = M.host(M.setup(m, s, env, 0), c), b = M.host(M.setup(m, s, { ...env, amp: 3 }, 0), c), r = M.host(M.setup(M.REF, M.REF.def, env, 0), c);
  assert.ok(Math.abs(b[0] - r[0]) > 2 * Math.abs(a[0] - r[0])); M.host(M.setup(M.REF, M.REF.def, { ...env, amp: 5 }, 0), c).forEach((x, i) => near(x, r[i], 1e-9));
});
test('kare hızı: milisaniyeye yuvarlanmış zamanlar ve atlanan karelerle de doğru', () => {
  const ms = t => Math.round(t * 1000) / 1000, run = (f, skip) => { const d = []; let p = 0; for (let i = 1; d.length < 48; i++) { if (skip(i)) continue; d.push(ms(i / f) - ms(p / f)); p = i; } return M.fpsFrom(d); };
  for (const f of [23.976, 24, 25, 29.97, 30, 50, 59.94, 60]) { assert.equal(run(f, () => false), f); assert.equal(run(f, i => i % 5 === 0), f, f + ' beşte bir atlama'); assert.equal(run(f, i => i % 7 === 3 || i % 7 === 4), f, f + ' ikili atlama'); }
  for (const f of [23.976, 24, 25, 29.97, 30]) assert.equal(run(f, i => i % 2 === 1), f, f + ' her ikinci kare atlanıyor');
});
test('profil bütünlüğü: her kaynak ve seçenek tanımlı', () => {
  for (const m of MONITORS) {
    m.spec.forEach(s => { assert.ok(SRC[s[3]], s[0]); assert.ok(NAMES.kind[s[2]], s[0]); });
    m.gamuts.forEach(g => assert.ok(M.PRIMARIES[g] && NAMES.gamut[g])); m.whites.forEach(w => assert.ok(M.WHITES[w] && NAMES.white[w])); m.eotfs.forEach(e => assert.ok(NAMES.eotf[e]));
  }
});
