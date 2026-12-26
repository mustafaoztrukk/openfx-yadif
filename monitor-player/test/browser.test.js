// node --test monitor-player/test/browser.test.js   (playwright + chromium + ffmpeg gerekir)
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const { execFileSync } = require('node:child_process'), { chromium, devices } = require('playwright');
const URL_ = 'file://' + path.resolve(__dirname, '../index.html');
let br, pg, clip; const errs = [];
const phoneClip = () => { if (!clip) { clip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mp-')), 'IMG_0001.webm'); execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x1428c8:s=360x640:r=30:d=3,format=gbrp,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', clip]); } return clip; };
test.before(async () => {
  br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errs.push(m.text()));
  await pg.goto(URL_); assert.deepEqual(errs, [], 'sayfa açılışta hata verdi');
  await pg.waitForFunction(() => MP.app && MP.check, null, { timeout: 10000 });
});
test.after(() => br.close());

test('tarayıcı Rec.709 videonun kod değerlerini koruyor', async () => {
  const c = await pg.evaluate(() => MP.check); assert.ok(!c.error, c.error); assert.ok(Math.min(c.direct, c.raw) <= 2, JSON.stringify(c));
});

test('GLSL ile JS modeli aynı çıktıyı veriyor (4 monitör × ayarlar × yamalar)', async () => {
  const r = await pg.evaluate(() => {
    const A = MP.app, R = A.R, gl = R.gl, M = MP.model, c = document.createElement('canvas'); c.width = 256; c.height = 16;
    const cols = [[0, 0, 0], [3, 3, 3], [8, 8, 8], [20, 20, 20], [64, 64, 64], [128, 128, 128], [200, 200, 200], [255, 255, 255], [191, 0, 0], [0, 191, 0], [0, 0, 191], [200, 141, 106], [12, 30, 60], [255, 255, 0], [90, 10, 70], [30, 90, 40]];
    const x = c.getContext('2d'); cols.forEach((k, i) => { x.fillStyle = `rgb(${k})`; x.fillRect(i * 16, 0, 16, 16); }); R.upload(c, 256, 16);
    let worst = 0, n = 0, at = ''; const d = new Uint8Array(4), base = { mode: 'rel', nits: 200, cr: 0, eotf: 'srgb', lux: 0, gain: 0, p3: R.p3 };
    for (const m of MP.MONITORS) for (const set of [{}, { eotf: '1886' }, { gamut: 'p3' }, { gamut: 'native' }, { white: 'D65' }, { white: m.whites[m.whites.length - 1] }, { lw: 400 }, { eotf: m.eotfs[0] }].concat(m.due ? [{ due: 'bri' }, { eotf: 'srgb' }] : []))
      for (const env of [{}, { lux: 50 }, { gain: 5 }, { amp: 3 }, { mode: 'abs', nits: 300 }, { cr: 1000 }, { eotf: '2.2' }]) {
        const p = M.setup(m, { ...m.def, ...set }, { ...base, ...env }, 60);
        R.clear(); R.draw([0, 0, 512, 32], [0, 0, 1, 1], [0, 0, 1, 1], [1, 0], 0, 0, p, null, false);
        cols.forEach((k, i) => { gl.readPixels(i * 32 + 16, A.R.canvas.height - 16, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d);
          M.host(p, k.map(v => v / 255)).forEach((v, q) => { n++; const e = Math.abs(v * 255 - d[q]); if (e > worst) { worst = e; at = JSON.stringify([m.id, set, env, k, v * 255, d[q]]); } }); });
      }
    A.pattern('night'); return { worst, n, at };
  });
  assert.ok(r.n > 5000); assert.ok(r.worst <= 1.01, `${r.worst} ${r.at}`);
});

test('ΔE haritası (GLSL) JS ile aynı basamağı veriyor', async () => {
  const bad = await pg.evaluate(() => {
    const A = MP.app, R = A.R, gl = R.gl, M = MP.model, N = 200, c = document.createElement('canvas'); c.width = N * 4; c.height = 8; const x = c.getContext('2d'), cols = []; let q = 5;
    const rnd = () => (q = q * 16807 % 2147483647) % 256; for (let i = 0; i < N; i++) { const k = [rnd(), rnd(), rnd()]; cols.push(k); x.fillStyle = `rgb(${k})`; x.fillRect(i * 4, 0, 4, 8); } R.upload(c, N * 4, 8);
    const T = [1, 2, 4, 6, 9], C = [28, 74, 138, 209, 255, 255], G = [28, 43, 69, 107, 173, 237], d = new Uint8Array(4), out = [];
    const E = { mode: 'rel', nits: 200, cr: 0, eotf: 'srgb', lux: 0, gain: 0, p3: R.p3 }, cg = MP.MONITORS[1];
    for (const base of [undefined, M.setup(cg, { ...cg.def, gamut: 'native', eotf: '1886' }, E, 0)]) for (const m of MP.MONITORS) { const p = M.setup(m, { ...m.def, gamut: 'native' }, E, 0, base);
      R.clear(); R.draw([0, 0, N * 4, 8], [0, 0, 1, 1], [0, 0, 1, 1], [1, 0], 0, 3, p, null, false);
      cols.forEach((k, i) => { const e = M.deltaE(p, k.map(v => v / 255)); if (T.some(t => Math.abs(t - e) < .02)) return; const z = T.filter(t => e >= t).length; gl.readPixels(i * 4 + 2, R.canvas.height - 4, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); if (Math.abs(d[0] - C[z]) > 2 || Math.abs(d[1] - G[z]) > 2) out.push([m.id, k, e, d[0], d[1]]); }); }
    A.pattern('night'); return out;
  });
  assert.deepEqual(bad, []);
});

test('açılışta dört panelin kendi rengi görünür; kalibre kipte fark kaybolur', async () => {
  const st = () => pg.evaluate(async () => { await new Promise(r => setTimeout(r, 900)); return JSON.parse(JSON.stringify(MP.app.stats)); });
  assert.equal(await pg.evaluate(() => MP.app.cells.length), 4); await pg.evaluate(() => MP.app.pattern('gamut')); const a = await st();
  assert.ok(a.cg2700x[0] > a.xmp310[0] && a.xmp310[0] > a.cg1[0] && a.cg1[0] > 1, JSON.stringify(a)); assert.match(await pg.textContent('[data-tag=cg2700x]'), /ΔE/); assert.ok(await pg.locator('#stab tbody tr').count() > 12);
  await pg.click('#mcal'); const b = await st(); assert.ok(['cg1', 'cg2700x', 'xmp310'].every(k => b[k][0] < .3) && b.hx3110[0] > .5, JSON.stringify(b)); await pg.click('#mnat');
});

test('HX3110 – CG1 düğmesi ikisini bölünmüş ekranda açar, fark CG1’e göre ölçülür', async () => {
  await pg.evaluate(() => MP.app.pattern('day')); await pg.waitForTimeout(500); const pair = await pg.evaluate(() => MP.app.stats['hx3110-cg1']); assert.ok(pair[0] > .8, String(pair));
  await pg.click('[data-pair="hx3110,cg1"]'); await pg.waitForTimeout(500);
  const r = await pg.evaluate(() => ({ side: [...document.querySelectorAll('.side')].map(e => e.textContent), base: document.getElementById('base').value, d: MP.app.stats.hx3110[0], self: MP.app.stats.cg1[0] }));
  assert.deepEqual(r.side, ['BVM-HX3110', 'CG1']); assert.equal(r.base, 'cg1'); assert.ok(Math.abs(r.d - pair[0]) < .05); assert.equal(r.self, 0);
  await pg.evaluate(() => { MP.app.S.base = 'ref'; location.hash = 'karsilastir'; }); await pg.waitForTimeout(300);
});

test('eski kayıt: Sony beyazı yeni fabrika değerine taşınır, kullanıcının seçimi sonra korunur', async () => {
  const c = await br.newContext(), q = await c.newPage(); await q.goto(URL_); const w = () => q.evaluate(() => MP.app.S.mon.hx3110.white);
  const put = o => q.evaluate(o => new Promise(k => setTimeout(() => { localStorage.setItem('rec709-sim-v2', JSON.stringify(o)); k(); }, 500)), o);
  await put({ mon: { hx3110: { gamut: '709', eotf: '2.4', white: 'D65', lw: 100 } }, cmp: 'cg1' }); await q.reload(); assert.equal(await w(), 'D65S');
  await put({ v: 3, mon: { hx3110: { gamut: '709', eotf: '2.4', white: 'D65', lw: 100 } } }); await q.reload(); assert.equal(await w(), 'D65'); await c.close();
});

test('17:9 panelde UHD görüntü 3840/4096 genişlik kaplar, 16:9 panelde tamamını', async () => {
  const w = await pg.evaluate(async () => { location.hash = 'karsilastir'; await new Promise(r => setTimeout(r, 300)); return MP.app.cells.map(c => [c.m.id, c.img[2], c.w]); });
  const o = Object.fromEntries(w.map(x => [x[0], x])); assert.ok(Math.abs(o.hx3110[1] - 3840 / 4096) < 1e-3); assert.equal(o.cg2700x[1], 1);
  assert.ok(Math.abs(o.xmp310[2] / o.cg2700x[2] - 697.4 / 596.2) < .02, 'gerçek boy oranı');
});

test('video dosyası açılır, oynar, kare hızı bulunur, piksel doğru okunur', async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mp-')), 'deneme.webm');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x1428c8:s=640x360:r=25:d=3,format=gbrp,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libvpx-vp9', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', f]);
  await pg.setInputFiles('#file', f); await pg.waitForFunction(() => MP.app.src.kind === 'vid' && MP.app.video.currentTime > .8, null, { timeout: 15000 });
  const r = await pg.evaluate(() => ({ fps: MP.app.fps, size: MP.app.size, px: [...MP.app.R.signal(1, 1, [.5, .5, 1e-4, 1e-4], [1, 0])].slice(0, 3), name: document.querySelector('#src option[value=file]').textContent }));
  assert.equal(r.fps, 25); assert.deepEqual(r.size, [640, 360]); [0x14, 0x28, 0xc8].forEach((v, i) => assert.ok(Math.abs(v - r.px[i]) <= 3, String(r.px))); assert.equal(r.name, 'deneme.webm');
  const t0 = await pg.evaluate(() => { document.getElementById('play').click(); return MP.app.video.currentTime; });
  await pg.click('#next'); await pg.waitForTimeout(400); const t1 = await pg.evaluate(() => MP.app.video.currentTime); assert.ok(t1 > t0 - .001 && t1 - t0 < .085, `${t0} → ${t1}`);
});

// Telefon davranışının taklidi. ios: kareler play() olmadan gelmez; kaynak: blob yalnız <source> ile açılır; güç: dokunmadan play() reddedilir.
const PHONE = mode => {
  let tapped = false; addEventListener('click', e => { if (e.isTrusted && e.target.id === 'tap') tapped = true; }, true);
  const P = HTMLMediaElement.prototype, play = P.play, ok = new WeakSet(), held = new WeakMap(), HOLD = ['loadeddata', 'canplay', 'canplaythrough', 'timeupdate'];
  const dead = v => mode === 'kaynak' && v.id === 'vid' && v.getAttribute('src');
  P.play = function () {
    if (dead(this)) return new Promise(() => {});
    if (mode === 'güç' && this.id === 'vid' && !tapped) return Promise.reject(new DOMException('izin yok', 'NotAllowedError'));
    ok.add(this); const h = held.get(this) || []; held.delete(this); setTimeout(() => h.forEach(t => this.dispatchEvent(new Event(t))), 0); return play.call(this);
  };
  const rs = Object.getOwnPropertyDescriptor(P, 'readyState').get; Object.defineProperty(P, 'readyState', { get() { return dead(this) ? 0 : ok.has(this) ? rs.call(this) : Math.min(1, rs.call(this)); } });
  const mk = document.createElement.bind(document);
  document.createElement = (n, o) => { const e = mk(n, o); if (n === 'video') for (const t of HOLD) e.addEventListener(t, v => { if (!ok.has(e) || dead(e)) { v.stopImmediatePropagation(); held.set(e, [...(held.get(e) || []), t]); } }, true); return e; };
};
for (const [mode, sel] of [['ios', '#gal'], ['ios', '#file'], ['kaynak', '#gal'], ['güç', '#gal']]) test(`telefon (${mode}): ${sel} dokunuşu seçiciyi açar, video ekrana gelir`, async () => {
  const c = await br.newContext({ ...devices['Pixel 7'] }), q = await c.newPage(), bad = []; q.on('pageerror', e => bad.push(String(e)));
  await q.addInitScript(PHONE, mode); await q.goto(URL_); await q.waitForFunction(() => window.MP && MP.app);
  const [ch] = await Promise.all([q.waitForEvent('filechooser', { timeout: 5000 }), q.locator(sel).tap()]);
  await ch.setFiles(phoneClip());
  if (mode === 'güç') { await q.locator('#tap').waitFor({ timeout: 5000 }); assert.equal(await q.evaluate(() => MP.app.src.kind), 'pat'); await q.locator('#tap').tap(); }
  await q.waitForFunction(() => MP.app.src.kind === 'vid' && MP.app.video.currentTime > .3, null, { timeout: 15000 });
  const px = await q.evaluate(() => [...MP.app.R.signal(1, 1, [.5, .5, 1e-4, 1e-4], [1, 0])].slice(0, 3)); [0x14, 0x28, 0xc8].forEach((v, i) => assert.ok(Math.abs(v - px[i]) <= 12, String(px)));
  assert.equal(await q.locator('#tap').isVisible(), false); assert.equal(await q.locator('#msg').isVisible(), false); assert.deepEqual(bad, []); await c.close();
});

test('telefon tam ekranı: iPhone gibi tarayıcı özelliği yokken de sahne ekranı kaplar, dikeyde görüntü çevrilir', async () => {
  const c = await br.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 760 } }), q = await c.newPage(), bad = []; q.on('pageerror', e => bad.push(String(e)));
  await q.addInitScript(() => { for (const k of ['requestFullscreen', 'webkitRequestFullscreen']) delete Element.prototype[k]; });
  await q.goto(URL_ + '#hx3110'); await q.waitForFunction(() => window.MP && MP.app);
  const st = () => q.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(), i = document.querySelector('.scr').getBoundingClientRect(), t = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return { full: MP.app.full, rot: MP.app.rot, s: [r.x, r.y, r.width, r.height].map(Math.round), i: [i.width, i.height].map(Math.round), n: MP.app.cells.length, on: !!t.closest('#stage'), split: MP.app.S.split }; });
  assert.equal((await st()).full, false); await q.locator('#fsopen').tap(); let r = await st();
  assert.deepEqual([r.full, r.rot, r.on], [true, true, true]); assert.deepEqual(r.s, [0, 0, 390, 760]); assert.ok(r.i[0] >= 380 && r.i[1] >= 690, String(r.i));   // 16:9, 390 genişlikte 693
  // çevrilmiş sahnede bölme çizgisi parmağı izler (yerel x = ekranda aşağı)
  const w = await q.locator('#wipe').boundingBox(); await q.mouse.move(w.x + w.width / 2, w.y + w.height / 2); await q.mouse.down(); await q.mouse.move(195, 200, { steps: 4 }); await q.mouse.up(); r = await st(); assert.ok(r.split > .2 && r.split < .28, String(r.split));
  await q.waitForTimeout(100); if (await q.locator('#fsbar').isHidden()) await q.touchscreen.tap(195, 600); await q.locator('#fstabs [data-tab=cg1]').tap(); await q.waitForFunction(() => location.hash === '#cg1'); assert.equal((await st()).full, true);
  await q.locator('#fstabs [data-tab=karsilastir]').tap(); await q.waitForFunction(() => MP.app.cells.length === 4); r = await st(); assert.equal(r.rot, false); assert.ok(r.i[0] > 250, 'dikeyde alt alta, büyük: ' + r.i);
  await q.locator('#fsclose').tap(); assert.equal((await st()).full, false);
  await q.setViewportSize({ width: 760, height: 390 }); await q.waitForFunction(() => MP.app.full); r = await st(); assert.deepEqual([r.rot, ...r.s], [false, 0, 0, 760, 390]);      // yan çevirince açılır
  await q.setViewportSize({ width: 390, height: 760 }); await q.waitForFunction(() => !MP.app.full); assert.equal(await q.evaluate(() => document.body.classList.contains('fs')), false);
  assert.deepEqual(bad, []); await c.close();
});

test('masaüstü tam ekranı: açılır, Esc ile kapanır, büyütme uyarısı görünür kalır', async () => {
  await pg.evaluate(() => { MP.app.S.amp = 3; location.hash = 'cg1'; }); await pg.waitForTimeout(200); await pg.click('#full'); await pg.waitForFunction(() => MP.app.full);
  assert.match(await pg.textContent('#fsnote'), /3 kat/); assert.ok(await pg.locator('#fsnote').isVisible()); await pg.keyboard.press('Escape'); await pg.waitForFunction(() => !MP.app.full && !document.fullscreenElement);
  await pg.evaluate(() => { MP.app.S.amp = 1; location.hash = 'karsilastir'; MP.app.layout(); }); await pg.waitForTimeout(200);
});

test('yanlış dosya anlaşılır bir ileti verir, oynatıcı çalışmaya devam eder', async () => {
  const f = path.join(os.tmpdir(), 'bozuk.mov'); fs.writeFileSync(f, 'video degil'); await pg.setInputFiles('#file', f);
  await pg.waitForFunction(() => /açılamadı/.test(document.getElementById('msg').textContent)); assert.equal(await pg.evaluate(() => MP.app.src.kind), 'pat');
});

test('dar ekranlarda yatay taşma yok; konsol temiz', async () => {
  for (const w of [360, 400, 720, 1024]) for (const h of ['cg2700x', 'karsilastir']) {
    await pg.setViewportSize({ width: w, height: 800 }); await pg.evaluate(x => { location.hash = x; }, h); await pg.waitForTimeout(250);
    const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(o <= 0, `${w}px ${h}: ${o}`);
  }
  assert.deepEqual(errs, []);
});
