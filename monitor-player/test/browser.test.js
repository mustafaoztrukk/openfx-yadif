// node --test monitor-player/test/browser.test.js   (playwright + chromium + ffmpeg gerekir)
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const { execFileSync } = require('node:child_process'), { chromium } = require('playwright');
const URL_ = 'file://' + path.resolve(__dirname, '../index.html');
let br, pg; const errs = [];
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
    for (const m of MP.MONITORS) for (const set of [{}, { eotf: '1886' }, { gamut: 'p3' }, { white: m.whites[m.whites.length - 1] }, { lw: 400 }, { eotf: m.eotfs[0] }].concat(m.due ? [{ due: 'bri' }, { eotf: 'srgb' }] : []))
      for (const env of [{}, { lux: 50 }, { gain: 5 }, { mode: 'abs', nits: 300 }, { cr: 1000 }, { eotf: '2.2' }]) {
        const p = M.setup(m, { ...m.def, ...set }, { ...base, ...env }, 60);
        R.clear(); R.draw([0, 0, 512, 32], [0, 0, 1, 1], [0, 0, 1, 1], [1, 0], 0, 0, p, null, false);
        cols.forEach((k, i) => { gl.readPixels(i * 32 + 16, A.R.canvas.height - 16, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d);
          M.host(p, k.map(v => v / 255)).forEach((v, q) => { n++; const e = Math.abs(v * 255 - d[q]); if (e > worst) { worst = e; at = JSON.stringify([m.id, set, env, k, v * 255, d[q]]); } }); });
      }
    A.pattern('night'); return { worst, n, at };
  });
  assert.ok(r.n > 5000); assert.ok(r.worst <= 1.01, `${r.worst} ${r.at}`);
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

test('yanlış dosya anlaşılır bir ileti verir, oynatıcı çalışmaya devam eder', async () => {
  const f = path.join(os.tmpdir(), 'bozuk.mov'); fs.writeFileSync(f, 'video degil'); await pg.setInputFiles('#file', f);
  await pg.waitForFunction(() => !document.getElementById('msg').hidden); assert.match(await pg.textContent('#msg'), /açılamadı/); assert.equal(await pg.evaluate(() => MP.app.src.kind), 'pat');
});

test('dar ekranlarda yatay taşma yok; konsol temiz', async () => {
  for (const w of [360, 400, 720, 1024]) for (const h of ['cg2700x', 'karsilastir']) {
    await pg.setViewportSize({ width: w, height: 800 }); await pg.evaluate(x => { location.hash = x; }, h); await pg.waitForTimeout(250);
    const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(o <= 0, `${w}px ${h}: ${o}`);
  }
  assert.deepEqual(errs, []);
});
