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
test('fabrika Rec.709: dört monitör de 100 nit D65 beyaz ve aynı primerler', () => {
  for (const m of MONITORS) {
    const p = M.setup(m, m.def, env, 100), w = M.light(p, [1, 1, 1]);
    near(w.Y, 100, 1e-6, m.id); near(w.xy[0], 0.3127, 1e-6); near(w.xy[1], 0.329, 1e-6);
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
  const m = mon('hx3110');
  near(M.srgbDec(M.host(M.setup(m, m.def, { ...env, mode: 'abs', nits: 400 }, 0), [1, 1, 1])[1]), 0.25, 1e-4);
  const h = M.host(M.setup(m, { ...m.def, white: 'D93' }, env, 0), [1, 1, 1]); near(Math.max(...h), 1, 1e-6); assert.ok(h[0] < h[2]);
});
test('profil bütünlüğü: her kaynak ve seçenek tanımlı', () => {
  for (const m of MONITORS) {
    m.spec.forEach(s => { assert.ok(SRC[s[3]], s[0]); assert.ok(NAMES.kind[s[2]], s[0]); });
    m.gamuts.forEach(g => assert.ok(M.PRIMARIES[g] && NAMES.gamut[g])); m.whites.forEach(w => assert.ok(M.WHITES[w] && NAMES.white[w])); m.eotfs.forEach(e => assert.ok(NAMES.eotf[e]));
  }
});
