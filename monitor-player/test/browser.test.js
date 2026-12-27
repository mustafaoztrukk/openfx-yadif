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
      for (const env of [{}, { lux: 50 }, { gain: 5 }, { head: 1.2 }, { mode: 'abs', nits: 300 }, { cr: 1000 }, { eotf: '2.2' }]) {
        const p = M.setup(m, { ...m.def, ...set }, { ...base, ...env }, 60);
        R.clear(); R.draw([0, 0, 512, 32], [0, 0, 1, 1], [0, 0, 1, 1], [1, 0], 0, 0, p, false);
        cols.forEach((k, i) => { gl.readPixels(i * 32 + 16, A.R.canvas.height - 16, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d);
          M.host(p, k.map(v => v / 255)).forEach((v, q) => { n++; const e = Math.abs(v * 255 - d[q]); if (e > worst) { worst = e; at = JSON.stringify([m.id, set, env, k, v * 255, d[q]]); } }); });
      }
    A.pattern('night'); return { worst, n, at };
  });
  assert.ok(r.n > 5000); assert.ok(r.worst <= 1.01, `${r.worst} ${r.at}`);
});

test('açılışta tek monitör, Rec.709’a kalibre; karşılaştırma öğesi yok', async () => {
  const r = await pg.evaluate(() => ({ id: MP.app.cell.m.id, g: MP.MONITORS.map(m => MP.app.S.mon[m.id].gamut), mon: document.querySelectorAll('.mon').length, tag: document.getElementById('tag').textContent, tabs: [...document.querySelectorAll('#tabs a')].map(a => a.textContent), text: document.body.innerText }));
  assert.equal(r.id, 'hx3110'); assert.deepEqual(r.g, ['709', '709', '709', '709']); assert.equal(r.mon, 1); assert.equal(r.tag, 'Rec.709, Gamma 2.4, D65, 100 nit'); assert.deepEqual(r.tabs, ['Sony HX3110', 'EIZO CG1', 'EIZO CG2700X', 'FSI XMP310']);
  assert.doesNotMatch(r.text, /ΔE|Referansla|Dördü yan yana|Fark neye/i); assert.equal(await pg.locator('#wfm').isVisible(), false);
});

test('her sekme görüntüyü o monitörün modeliyle çizer; açık kaynak değişmez', async () => {
  await pg.evaluate(() => MP.app.pattern('win100'));
  for (const id of ['cg1', 'cg2700x', 'xmp310', 'hx3110']) {
    await pg.click(`#tabs a[href="#${id}"]`); await pg.waitForFunction(i => MP.app.cell.m.id === i, id); await pg.waitForTimeout(250);
    const r = await pg.evaluate(() => { const A = MP.app, R = A.R, gl = R.gl, c = A.cell, d = new Uint8Array(4); A.render(); gl.readPixels(c.px[0] + c.px[2] / 2, R.canvas.height - c.px[1] - c.px[3] / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); return { d: [...d].slice(0, 3), want: MP.model.host(A.params(c.m), [1, 1, 1]).map(v => v * 255), pat: A.S.pat }; });
    r.want.forEach((v, i) => assert.ok(Math.abs(v - r.d[i]) <= 1.6, `${id} ${r.want} ${r.d}`)); assert.equal(r.pat, 'win100');
    const [R_, , B_] = r.d; if (id === 'hx3110') assert.ok(B_ - R_ > 5, 'Sony beyazı soğuk'); else assert.ok(Math.abs(B_ - R_) <= 1, id + ' nötr');
  }
  await pg.evaluate(() => MP.app.pattern('day'));
});

test('eski kayıt: Sony beyazı yeni fabrika değerine taşınır, kullanıcının seçimi sonra korunur', async () => {
  const c = await br.newContext(), q = await c.newPage(); await q.goto(URL_); const w = () => q.evaluate(() => MP.app.S.mon.hx3110.white);
  const put = o => q.evaluate(o => new Promise(k => setTimeout(() => { localStorage.setItem('rec709-sim-v2', JSON.stringify(o)); k(); }, 500)), o);
  await put({ mon: { hx3110: { gamut: '709', eotf: '2.4', white: 'D65', lw: 100 } }, cmp: 'cg1' }); await q.reload(); assert.equal(await w(), 'D65S');
  await put({ v: 3, native: true, amp: 4, view: 3, gain: 5, base: 'cg1', mon: { hx3110: { gamut: '709', eotf: '2.4', white: 'D65', lw: 100 } } }); await q.reload(); assert.equal(await w(), 'D65');
  assert.deepEqual(await q.evaluate(() => [MP.app.S.view, MP.app.S.gain, MP.app.S.mon.cg1.gamut, 'native' in MP.app.S]), [0, 0, '709', false]);                    // eski karşılaştırma kipi kalibre açılır
  await q.selectOption('#gamut', 'native'); assert.match(await q.textContent('#tag'), /^Native/); await q.waitForTimeout(500); await q.reload(); assert.equal(await q.evaluate(() => MP.app.S.mon.hx3110.gamut), 'native'); await c.close();
});

test('17:9 panelde UHD görüntü 3840/4096 genişlik kaplar, 16:9 panelde tamamını', async () => {
  const w = async id => { await pg.evaluate(i => { location.hash = i; }, id); await pg.waitForFunction(i => MP.app.cell.m.id === i, id); return pg.evaluate(() => MP.app.cell.img[2]); };
  assert.ok(Math.abs(await w('hx3110') - 3840 / 4096) < 1e-3); assert.equal(await w('cg2700x'), 1);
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
  const st = () => q.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(), i = document.querySelector('.scr').getBoundingClientRect(), t = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return { full: MP.app.full, rot: MP.app.rot, s: [r.x, r.y, r.width, r.height].map(Math.round), i: [i.width, i.height].map(Math.round), on: !!t.closest('#stage'), cx: MP.app.S.cx }; });
  assert.equal((await st()).full, false); await q.locator('#fsopen').tap(); let r = await st();
  assert.deepEqual([r.full, r.rot, r.on], [true, true, true]); assert.deepEqual(r.s, [0, 0, 390, 760]); assert.ok(r.i[0] >= 380 && r.i[1] >= 690, String(r.i));   // 16:9, 390 genişlikte 693
  // çevrilmiş sahnede yakınlaştırılmış görüntü parmağı izler (yerel x = ekranda aşağı)
  await q.evaluate(() => { MP.app.S.zoom = 4; }); await q.mouse.move(195, 200); await q.mouse.down(); await q.mouse.move(195, 340, { steps: 4 }); await q.mouse.up(); r = await st(); assert.ok(r.cx > .43 && r.cx < .46, String(r.cx)); await q.evaluate(() => { MP.app.S.zoom = 1; });
  await q.waitForTimeout(100); if (await q.locator('#fsbar').isHidden()) await q.touchscreen.tap(195, 600); await q.locator('#fstabs [data-tab=cg1]').tap(); await q.waitForFunction(() => location.hash === '#cg1'); assert.equal((await st()).full, true);
  await q.locator('#fsclose').tap(); assert.equal((await st()).full, false);
  await q.setViewportSize({ width: 760, height: 390 }); await q.waitForFunction(() => MP.app.full); r = await st(); assert.deepEqual([r.rot, ...r.s], [false, 0, 0, 760, 390]);      // yan çevirince açılır
  await q.setViewportSize({ width: 390, height: 760 }); await q.waitForFunction(() => !MP.app.full); assert.equal(await q.evaluate(() => document.body.classList.contains('fs')), false);
  assert.deepEqual(bad, []); await c.close();
});

test('masaüstü tam ekranı: açılır, Esc ile kapanır; açık araç uyarısı görünür ve tek düğmeyle kapanır', async () => {
  await pg.evaluate(() => { location.hash = 'cg1'; }); await pg.click('#tools > summary'); await pg.waitForTimeout(400); await pg.fill('#gain', '3'); await pg.click('#full'); await pg.waitForFunction(() => MP.app.full);
  assert.match(await pg.textContent('#fsnote'), /gölge \+3 durak/); assert.ok(await pg.locator('#fsnote').isVisible()); await pg.keyboard.press('Escape'); await pg.waitForFunction(() => !MP.app.full && !document.fullscreenElement);
  assert.match(await pg.textContent('#ptab'), /nit/); await pg.click('#plain'); assert.equal(await pg.locator('#badge').isVisible(), false); assert.equal(await pg.evaluate(() => MP.app.S.gain), 0);
});

test('yanlış dosya anlaşılır bir ileti verir, oynatıcı çalışmaya devam eder', async () => {
  const f = path.join(os.tmpdir(), 'bozuk.mov'); fs.writeFileSync(f, 'video degil'); await pg.setInputFiles('#file', f);
  await pg.waitForFunction(() => /açılamadı/.test(document.getElementById('msg').textContent)); assert.equal(await pg.evaluate(() => MP.app.src.kind), 'pat');
});

test('dar ekranlarda yatay taşma yok; konsol temiz', async () => {
  for (const w of [360, 400, 720, 1024]) for (const h of ['cg2700x', 'hx3110']) {
    await pg.setViewportSize({ width: w, height: 800 }); await pg.evaluate(x => { location.hash = x; }, h); await pg.waitForTimeout(250);
    const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(o <= 0, `${w}px ${h}: ${o}`);
  }
  assert.deepEqual(errs, []);
});
