(function () {
  'use strict';
  const { model: M, MONITORS, SRC, NAMES, PATTERNS, PAT_SIZE, scopes } = MP;
  const $ = id => document.getElementById(id);
  const byId = id => MONITORS.find(m => m.id === id);
  const short = m => m.name.replace('ColorEdge ', '').replace('PROMINENCE ', '');
  const tr = (x, d) => x.toLocaleString('tr-TR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const nit = x => x >= 100 ? tr(x, 0) : x >= 10 ? tr(x, 1) : x >= 1 ? tr(x, 2) : x === 0 ? '0' : x.toLocaleString('tr-TR', { maximumSignificantDigits: 2 });
  const QUAD = 'karsilastir', KEY = 'rec709-sim-v2', OLD = 'rec709-sim-v1';

  // ---------- durum ----------
  const fresh = () => ({
    mon: Object.fromEntries(MONITORS.map(m => [m.id, Object.assign({}, m.def)])),
    host: { mode: 'rel', nits: 200, cr: 0, eotf: 'srgb' },
    native: true, view: 0, amp: 1, xy: {}, lux: 0, gain: 0, chan: 0, base: 'ref', wipe: true, v: 3, split: .5, zoom: 1, cx: .5, cy: .5, mark: '', range: 'auto', wmode: 'parade', pat: 'day', pin: [.19, .53]
  });
  const okXY = q => { if (!Array.isArray(q) || q.length !== 3 || !q.flat().every(v => typeof v === 'number' && v > .001 && v < .85)) return false; const [a, b, c] = q; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) > .02; };
  let S = fresh();
  function restore(o) {
    if (!o || typeof o !== 'object') return;
    const f = fresh();
    for (const k in f) if (o[k] !== undefined && typeof o[k] === typeof f[k]) S[k] = f[k] instanceof Object && !Array.isArray(f[k]) ? Object.assign(f[k], o[k]) : o[k];
    if (!(o.v >= 3)) { S.v = 3; const w = S.mon.hx3110; if (w && byId('hx3110').whites.includes(w.white + 'S')) w.white += 'S'; }   // eski kayıt: Sony'nin fabrika beyazı bilinmiyordu
    if (S.base !== 'ref' && !byId(S.base)) S.base = 'ref';
    for (const m of MONITORS) {                       // eski kayıtta artık olmayan seçenek varsa fabrikaya dön
      const s = S.mon[m.id] = Object.assign({}, m.def, S.mon[m.id]);
      const q = S.xy[m.id]; if (q && !okXY(q)) delete S.xy[m.id];
      if (!m.gamuts.includes(s.gamut) || !m.eotfs.includes(s.eotf) || !m.whites.includes(s.white)) S.mon[m.id] = Object.assign({}, m.def);
    }
  }
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o) restore(o); else { const v1 = JSON.parse(localStorage.getItem(OLD)); if (v1) restore({ mon: v1.mon, host: v1.host }); } } catch (e) { /* depolama yok */ }
  const hot = window.claude && window.claude.hot;
  if (hot) { restore(hot.data); if (hot.snapshot) hot.snapshot(() => S); }
  let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* yok */ } }, 300); };

  let tab = QUAD, apl = 0, stats = {}, dirty = true, scopeDirty = true;
  const touch = () => { dirty = scopeDirty = shiftDirty = true; save(); };

  // ---------- çizici ----------
  const cv = $('gl'); let R = null;
  try { R = new MP.Renderer(cv); } catch (e) { say('Bu tarayıcıda WebGL2 çalışmıyor; görüntü çizilemiyor. Güncel Chrome, Edge, Firefox veya Safari deneyin.', true); }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); say('Ekran kartı bağlantısı koptu. Sayfayı yenileyin.', true); });

  const env = () => ({ mode: S.host.mode, nits: +S.host.nits, cr: +S.host.cr, eotf: S.host.eotf, lux: S.lux, gain: S.gain, amp: S.amp, p3: !!(R && R.p3), head: headOf(tab === QUAD ? MONITORS : [byId(tab), cmpOf()]) });
  const headOf = l => Math.max(1, ...l.filter(m => m && m !== M.REF).map(m => M.peakOf(m, setOf(m), !!(R && R.p3))));
  const xyOf = m => S.xy[m.id] || m.native.xy;
  const setOf = m => m === M.REF ? Object.assign({}, M.REF.def, { lw: byId(tab) ? S.mon[tab].lw : 100 }) : S.native ? Object.assign({}, S.mon[m.id], { gamut: 'native', xy: xyOf(m) }) : S.mon[m.id];
  const baseMon = () => byId(S.base) || M.REF;                 // farkın ölçüldüğü ekran: Rec.709 referansı veya bir monitör
  const params = m => { const e = env(), b = baseMon(); return M.setup(m, setOf(m), e, apl, M.setup(b, setOf(b), e, apl)); };
  const cmpOf = () => tab === QUAD || !S.wipe ? null : S.base === tab ? M.REF : baseMon();
  const nameOf = m => m === M.REF ? 'Rec.709 referansı' : short(m);
  const toBase = () => short(baseMon()) + (/310|3110/.test(S.base) ? '’a' : '’e');       // "XMP310’a göre", "CG1’e göre"
  const RANGE = { auto: [1, 0], exp: [255 / 219, -16 / 219], comp: [219 / 255, 16 / 255] };

  // ---------- kaynak ----------
  const video = document.createElement('video'); video.playsInline = true; video.loop = true; video.volume = .8; video.preload = 'auto';
  video.id = 'vid'; video.setAttribute('playsinline', ''); video.setAttribute('aria-hidden', 'true'); video.tabIndex = -1; document.body.append(video);   // iOS, belgeye eklenmemiş videonun karelerini güncellemeyebilir
  const pc = document.createElement('canvas'); [pc.width, pc.height] = PAT_SIZE; const pctx = pc.getContext('2d', { willReadFrequently: false });
  let src = { kind: 'pat' }, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, clock = 3.4, last = 0, blobUrl = '', fpsAuto = 24, newFrame = false, mt = -1;
  let size = PAT_SIZE;

  function say(t, keep) { const m = $('msg'); m.textContent = t; m.hidden = !t; clearTimeout(say.t); if (t && !keep) say.t = setTimeout(() => { m.hidden = true; }, 6000); }
  function pattern(id) {
    const p = PATTERNS.find(x => x.id === id) || PATTERNS[0]; S.pat = p.id; video.pause(); src = { kind: 'pat', p }; size = PAT_SIZE;
    drawPattern(); $('src').value = p.id; ui(); touch();
  }
  function drawPattern() {
    if (src.p.anim) src.p.anim(pctx, clock); else { pctx.globalCompositeOperation = 'source-over'; pctx.globalAlpha = 1; src.p.draw(pctx); }
    if (R) R.upload(pc, pc.width, pc.height); dirty = scopeDirty = true;
  }
  let job = 0;                                              // son seçilen dosya; eskisinden geç gelen olaylar yok sayılır
  function openFile(f) {
    if (!f) return;
    const id = ++job, live = () => id === job, n = '“' + f.name + '”', img = /^image\//.test(f.type);
    const fail = why => { if (!live()) return; $('tap').hidden = true; say(`${n} bu tarayıcıda açılamadı (${f.type || 'türü belirsiz'}, ${why}). ${img ? 'JPEG veya PNG kopya deneyin.' : 'ProRes, DNxHR ve bazı HEVC dosyaları desteklenmez; H.264 (MP4) kopya deneyin.'}`, true); pattern(S.pat); };
    $('tap').hidden = true;
    if (!f.size) return say(n + ' boş geldi. Dosya iCloud veya Google Fotoğraflar’da duruyorsa önce cihaza indirin, sonra yeniden seçin.', true);
    say(n + ' açılıyor…', true);
    const named = () => { let o = $('src').querySelector('[value=file]'); if (!o) { o = new Option('', 'file'); $('src').prepend(o); } o.textContent = f.name; $('src').value = 'file'; $('tap').hidden = true; say(''); };
    if (img) openImage(f, live, named, fail);
    else openVideo(f, live, named, why => /^video\//.test(f.type) ? fail(why) : openImage(f, live, named, () => fail(why)));   // türü yazmayan dosya fotoğraf da olabilir
  }
  const setUrl = f => { if (blobUrl) URL.revokeObjectURL(blobUrl); return blobUrl = URL.createObjectURL(f); };
  function openImage(f, live, named, fail) {
    const im = new Image(), url = URL.createObjectURL(f); im.onerror = () => { URL.revokeObjectURL(url); if (live()) fail('görsel çözülemedi'); };
    im.onload = () => {
      URL.revokeObjectURL(url); if (!live()) return;
      let s = im, w = im.naturalWidth, h = im.naturalHeight; const k = Math.min(1, (R ? R.max : 4096) / Math.max(w, h));
      if (k < 1) { s = document.createElement('canvas'); w = s.width = Math.floor(w * k); h = s.height = Math.floor(h * k); s.getContext('2d').drawImage(im, 0, 0, w, h); }
      video.pause(); src = { kind: 'img', el: s }; size = [w, h]; if (R) R.upload(s, w, h); named(); ui(); touch();
    };
    im.src = url;
  }
  /* Telefonlar (özellikle iOS) ilk kareyi ancak play() çağrılınca yükler; bu yüzden beklemeden başlatılır.
     Sesli başlatma reddedilirse sessiz, o da reddedilirse (Düşük Güç Modu) kullanıcının dokunuşuyla başlar. */
  function openVideo(f, live, named, fail) {
    const ways = [f, f.slice(0, f.size, 'video/mp4')]; let n = -1, done = false, timer = 0;    // 2. yol: bazı iOS sürümleri blob'u yalnız <source> ile açıyor
    const ready = () => {
      if (done || !live() || video.readyState < 2) return; if (!video.videoWidth) return next('görüntü yok');
      done = true; clearTimeout(timer); src = { kind: 'vid' }; size = [video.videoWidth, video.videoHeight]; newFrame = true;
      video.playbackRate = +$('rate').value; named(); ui(); touch(); setTimeout(tagCheck, 400);
    };
    const start = async tapped => {
      const me = n, ours = () => live() && !done && me === n;
      for (const quiet of [false, true]) {
        video.muted = quiet;
        try { await video.play(); if (ours()) ready(); return; } catch (e) { if (!ours() || e.name !== 'NotAllowedError') return; }
      }
      if (!tapped) { say(''); $('tap').hidden = false; $('tap').onclick = () => { $('tap').hidden = true; say('Video başlatılıyor…', true); start(true); }; }
      else say('Telefon videoyu başlatmaya izin vermedi. Düşük Güç Modu’nu kapatıp yeniden deneyin.', true);
    };
    function next(why) {
      if (done || !live()) return; clearTimeout(timer); if (++n >= ways.length) return fail(why);
      const url = setUrl(ways[n]), me = n; video.removeAttribute('src'); video.textContent = '';
      if (n) { const s = document.createElement('source'); s.type = 'video/mp4'; s.src = url; s.onerror = () => { if (me === n) next(why); }; video.append(s); } else video.src = url;
      video.load(); start();
      timer = setTimeout(() => { if (!done && me === n && video.readyState < 1 && $('tap').hidden) next('dosya yüklenmedi'); }, n ? 25000 : 8000);
    }
    mt = -1; fpsAuto = 24; seen.length = 0;
    video.onerror = () => { if (live() && video.getAttribute('src')) next('hata ' + (video.error ? video.error.code : '?')); };
    video.onloadeddata = video.oncanplay = video.ontimeupdate = ready;
    next();
  }
  function tagCheck() {                                     // Rec.709 dışı etiket varsa söyle
    if (!window.VideoFrame || src.kind !== 'vid') return;
    try {
      const f = new VideoFrame(video), c = f.colorSpace.toJSON(); f.close();
      if (/pq|hlg/.test(c.transfer || '')) say('Bu dosya HDR (' + c.transfer.toUpperCase() + ') etiketli. Oynatıcı yalnız SDR Rec.709 içindir; görüntüye güvenmeyin.', true);
      else if (/2020|smpte432/.test(c.primaries || '')) say('Bu dosya Rec.709 dışında bir renk uzayıyla etiketli (' + c.primaries + '). Tarayıcı kendi dönüşümünü uygular.', true);
    } catch (e) { /* kare henüz yok */ }
  }
  const seen = [];
  let vfT = 0, vfC = -1;
  function onFrame(now, meta) {
    newFrame = true; vfT = performance.now();
    const d = meta.mediaTime - mt; mt = meta.mediaTime;
    if (d > .005 && d < .3) { seen.push(d); if (seen.length > 48) seen.shift(); if (seen.length > 7) fpsAuto = M.fpsFrom(seen); }
    video.requestVideoFrameCallback(onFrame);
  }
  const rvfc = 'requestVideoFrameCallback' in video; if (rvfc) video.requestVideoFrameCallback(onFrame);
  video.addEventListener('seeked', () => { newFrame = true; });
  for (const e of ['play', 'pause', 'durationchange']) video.addEventListener(e, () => ui());
  const fps = () => +$('fps').value || fpsAuto;

  function togglePlay() { if (src.kind === 'vid') { if (video.paused) video.play().catch(() => {}); else video.pause(); } else if (src.kind === 'pat' && src.p.anim) { playing = !playing; ui(); } }
  function step(n) {
    if (src.kind === 'vid') { video.pause(); const f = fps(); video.currentTime = Math.min(video.duration || 0, Math.max(0, (Math.round(video.currentTime * f - .25) + n + .25) / f)); }
    else if (src.kind === 'pat' && src.p.anim) { playing = false; clock = Math.max(0, clock + n / 24); drawPattern(); ui(); }
  }
  const jump = s => { if (src.kind === 'vid') video.currentTime = Math.min(video.duration || 0, Math.max(0, video.currentTime + s)); };
  function tc(t, f) { const n = Math.floor(t * f + .01), r = Math.round(f), p = x => String(x).padStart(2, '0'), s = Math.floor(n / r); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60, n % r].map(p).join(':'); }

  // ---------- yerleşim: aynı ölçekte mm -> piksel ----------
  let cells = [];
  const coarse = matchMedia('(pointer: coarse)'); let fs = false, rot = false;
  // Olayın sahne içindeki yeri; sahne 90° çevriliyse eksenler de çevrilir
  const loc = e => { const r = $('stage').getBoundingClientRect(); return rot ? [e.clientY - r.top, r.right - e.clientX] : [e.clientX - r.left, e.clientY - r.top]; };
  function layout() {
    const st = $('stage'), full = fs; rot = fs && coarse.matches && tab !== QUAD && innerHeight > innerWidth && size[0] > size[1];
    st.classList.toggle('quad', tab === QUAD); st.classList.toggle('full', fs); st.classList.toggle('rot', rot); document.body.classList.toggle('fs', fs);
    const W = st.clientWidth, H = st.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const quad = tab === QUAD, list = quad ? MONITORS : [byId(tab)];
    const bz = full && !quad ? 0 : full ? 5 : 11, tagH = full ? (quad ? 26 : 0) : quad || W < 600 ? 50 : 30, pad = full ? (quad ? 5 : 0) : quad ? (W < 600 ? 6 : 12) : 22;   // bz: mm
    const mm = m => full && !quad ? size : m.mm;                // tek monitörlü tam ekranda panelin değil görüntünün oranı: en büyük resim
    const maxW = Math.max(...list.map(m => mm(m)[0])) + 2 * bz, maxH = Math.max(...list.map(m => mm(m)[1])) + 2 * bz, fit = n => Math.min((W / n - 2 * pad) / maxW, (H / (list.length / n) - tagH - 2 * pad) / maxH);
    const n = !quad ? 1 : full ? [1, 2, 4].reduce((a, b) => fit(b) > fit(a) ? b : a) : 2, k = fit(n), cw = W / n, ch = H / (list.length / n);
    cells = list.map((m, i) => {
      const w = mm(m)[0] * k, h = mm(m)[1] * k, b = bz * k, x = (i % n) * cw + (cw - w) / 2, y = (i / n | 0) * ch + (ch - tagH - h) / 2;
      const px = [x, y, w, h].map(v => Math.round(v * dpr)), ia = size[0] / size[1], pa = full && !quad ? ia : m.px[0] / m.px[1];
      const iw = Math.min(1, ia / pa), ih = Math.min(1, pa / ia);
      return { m, x: px[0] / dpr, y: px[1] / dpr, w: px[2] / dpr, h: px[3] / dpr, b, px, img: [(1 - iw) / 2, (1 - ih) / 2, iw, ih] };
    });
    $('cells').innerHTML = cells.map((c, i) => `<div class="mon" style="left:${c.x - c.b}px;top:${c.y - c.b}px;width:${c.w + 2 * c.b}px;height:${c.h + 2 * c.b}px"><div class="scr" data-i="${i}" style="left:${c.b}px;top:${c.b}px;width:${c.w}px;height:${c.h}px"></div>${tagH ? `<div class="tag"><b>${c.m.maker === 'Flanders Scientific' ? 'FSI' : c.m.maker} ${short(c.m)}</b><i data-tag="${c.m.id}"></i></div>` : ''}</div>`).join('');
    overlay(); tags(); dirty = true;
  }
  function overlay() {
    const box = (c, ix, iy, iw, ih) => `<div class="box" style="left:${c.x + ix}px;top:${c.y + iy}px;width:${iw}px;height:${ih}px"></div>`;
    let h = '';
    for (const c of cells) {
      const X = c.img[0] * c.w, Y = c.img[1] * c.h, w = c.img[2] * c.w, hh = c.img[3] * c.h;
      if (S.mark && S.zoom === 1) {
        if (S.mark === 'safe') for (const s of [.93, .9]) h += box(c, X + w * (1 - s) / 2, Y + hh * (1 - s) / 2, w * s, hh * s);
        else { const a = +S.mark, ia = w / hh, bw = a > ia ? w : hh * a, bh = a > ia ? w / a : hh; h += box(c, X + (w - bw) / 2, Y + (hh - bh) / 2, bw, bh); }
      }
      const z = zoomRect(), u = (S.pin[0] - z[0]) / z[2], v = (S.pin[1] - z[1]) / z[3];
      if (!fs && u > 0 && u < 1 && v > 0 && v < 1) h += `<div class="pin" style="left:${c.x + X + u * w}px;top:${c.y + Y + v * hh}px"></div>`;
    }
    const c = cells[0], cmp = cmpOf(), wp = $('wipe'); wp.hidden = !cmp;
    if (cmp) {
      wp.style.cssText = `left:${c.x + c.w * S.split}px;top:${c.y}px;height:${c.h}px`; wp.setAttribute('aria-valuenow', Math.round(S.split * 100));
      h += `<div class="side" style="left:${c.x + 8}px">${short(c.m)}</div><div class="side" style="right:${$('stage').clientWidth - c.x - c.w + 8}px">${nameOf(cmp)}</div>`.replace(/style="/g, `style="top:${c.y + 8}px;`);
    }
    $('over').innerHTML = h;
  }
  function tags() { document.querySelectorAll('[data-de]').forEach(e => { const d = stats[e.dataset.de]; e.textContent = e.dataset.de === S.base ? 'referans' : d ? `${tr(d[0], 1)} (en çok ${tr(d[1], 1)})` : ''; }); document.querySelectorAll('[data-tag]').forEach(e => { const p = params(byId(e.dataset.tag)); const d = stats[e.dataset.tag], w = tab === QUAD && (fs || $('stage').clientWidth < 900); e.textContent = e.dataset.tag === S.base ? (w ? 'referans' : 'Fark buna göre ölçülüyor') : d ? `${w ? '' : S.base === 'ref' ? 'Rec.709’dan farkı ' : toBase() + ' göre farkı '}ΔE ${tr(d[0], 1)}, en çok ${tr(d[1], 1)}` : `siyah ${nit(p.Lb)} nit`; }); }
  const zoomRect = () => { const s = 1 / S.zoom, c = v => Math.min(1 - s, Math.max(0, v - s / 2)); return [c(S.cx), c(S.cy), s, s]; };

  function render() {
    if (!R) return; R.clear(); const z = zoomRect(), v = S.view, r = RANGE[S.range], cmp = cmpOf();
    for (const c of cells) {
      R.draw(c.px, c.img, z, r, S.chan, v, params(c.m), cmp ? [0, S.split] : null);
      if (cmp) R.draw(c.px, c.img, z, r, S.chan, v === 3 ? 0 : v, params(cmp), [S.split, 1]);
    }
  }

  // ---------- ölçüm ----------
  const SW = 256, SH = 144, PAIRS = MONITORS.flatMap((a, i) => MONITORS.slice(i + 1).map(b => [a.id, b.id]));
  function measure() {
    if (!R) return;
    const px = R.signal(SW, SH, [0, 0, 1, 1], RANGE[S.range]);
    const e = M.eotfParams('2.4', 1, 0); let sum = 0;     // ortalama parlaklık (APL): 709 luma, gamma 2.4
    for (let i = 0; i < px.length; i += 4) sum += .2126 * M.eotf(e, px[i] / 255) + .7152 * M.eotf(e, px[i + 1] / 255) + .0722 * M.eotf(e, px[i + 2] / 255);
    const a = 100 * sum / (SW * SH); if (Math.abs(a - apl) > .3) { apl = a; dirty = true; tags(); }
    // Renk farkı: her monitör için örneklenen piksellerde ΔE2000 ortalaması ve en büyüğü
    const all = MONITORS.map(params), base = params(baseMon()), jobs = MONITORS.map((q, k) => [q.id, 4, k, 0, 0]).concat(tab === QUAD ? PAIRS.map(([a, b]) => [a + '-' + b, MONITORS.indexOf(byId(a)), MONITORS.indexOf(byId(b)), 0, 0]) : []); let n = 0;
    for (let i = 0; i < SW * SH; i += 23) {
      const c = [px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255], l = all.map(p => M.monLab(p, c)); l.push(M.monLab(base, c)); n++;
      for (const j of jobs) { const d = M.dE2000(l[j[1]], l[j[2]]); j[3] += d; if (d > j[4]) j[4] = d; }
    }
    stats = {}; for (const j of jobs) stats[j[0]] = [j[3] / n, j[4]]; tags();
    if (shiftDirty || performance.now() - shiftT > 1500) { shiftT = performance.now(); shiftDirty = false; shift(px, all); }
    const m = byId(tab) || M.REF, p = params(m);
    if ($('wfm').getBoundingClientRect().top < innerHeight) {
      scopes.waveform($('wfm'), px, SW, SH, S.wmode, v => tab === QUAD ? '' : nit(M.eotf(p.e, v) * p.abl + p.refl));
      scopes.vectorscope($('vec'), px, SW, SH); scopes.cie($('cie'), px, SW, SH, p, S.native ? (m === M.REF ? MONITORS : [m]).map(xyOf) : m === M.REF || S.mon[m.id].gamut === '709' ? [] : [M.PRIMARIES[S.mon[m.id].gamut]]);
    }
    readouts(p); probe(S.pin);
  }
  function probe(uv) {
    if (!R) return;
    const d = R.signal(1, 1, [uv[0] - 5e-5, uv[1] - 5e-5, 1e-4, 1e-4], RANGE[S.range]), c = [d[0], d[1], d[2]], s = c.map(x => x / 255);
    const Yr = M.rgbToXYZ('709', 'D65')[1], ideal = s.reduce((a, v, i) => a + Yr[i] * 100 * Math.pow(v, 2.4), 0);
    $('psig').innerHTML = `<i style="background:rgb(${c})"></i>Sinyal RGB %${s.map(v => tr(v * 100, 1)).join(' / ')}, kusursuz 2.4: ${nit(ideal)} nit`;
    $('ptab').innerHTML = MONITORS.map(m => {
      const p = params(m), l = M.light(p, s);
      return `<tr${m.id === tab ? ' class="act"' : ''}><td>${short(m)}</td><td>${nit(l.Y)}</td><td>${l.xy.map(v => tr(v, 3)).join(' ')}</td><td>${tr(M.deltaE(p, s), 1)}</td></tr>`;
    }).join('');
  }

  // ---------- renk kayması tablosu ----------
  let shiftT = 0, shiftDirty = true, shiftHtml = '';
  const BASE = [['Beyaz', 1, 1, 1], ['Nötr gri', .5, .5, .5], ['Açık ten', .78, .58, .47], ['Koyu ten', .45, .32, .26], ['Kırmızı', 1, 0, 0], ['Yeşil', 0, 1, 0], ['Mavi', 0, 0, 1], ['Camgöbeği', 0, 1, 1], ['Macenta', 1, 0, 1], ['Sarı', 1, 1, 0]];
  function hueOf(c) { const a = Math.max(...c), d = a - Math.min(...c); if (!d) return 0; const [r, g, b] = c, h = a === r ? (g - b) / d % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; }
  function colorName(c) {
    const h = hueOf(c), a = Math.max(...c), sat = 1 - Math.min(...c) / a;
    if (h >= 10 && h < 42 && a < .7) return a < .4 ? 'Koyu kahverengi' : 'Kahverengi'; if (h >= 10 && h < 42 && sat < .55) return 'Ten, kum';
    const n = [[14, 'kırmızı'], [42, 'turuncu'], [68, 'sarı'], [160, 'yeşil'], [200, 'camgöbeği'], [255, 'mavi'], [290, 'mor'], [340, 'macenta'], [361, 'kırmızı']].find(x => h < x[0])[1];
    const t = (a < .4 ? 'koyu ' : a > .8 && Math.min(...c) > .45 ? 'açık ' : '') + n; return t[0].toLocaleUpperCase('tr-TR') + t.slice(1);
  }
  /* Karedeki belirgin renkler: 24 ton × 3 parlaklık kutusunda, alan × doygunluk ağırlığıyla ilk altısı */
  function palette(px) {
    const B = {};
    for (let i = 0; i < SW * SH * 4; i += 12) {
      const c = [px[i], px[i + 1], px[i + 2]], a = Math.max(...c), d = a - Math.min(...c); if (d < 22 || a < 40) continue;
      const k = (hueOf(c) / 15 | 0) + '-' + (a < 100 ? 0 : a < 190 ? 1 : 2), b = B[k] || (B[k] = [0, 0, 0, 0, 0]); b[0] += c[0]; b[1] += c[1]; b[2] += c[2]; b[3]++; b[4] += d;
    }
    const l = Object.values(B).filter(b => b[3] > 12).sort((x, y) => y[4] - x[4]), out = [];
    for (const b of l) { const c = [0, 1, 2].map(i => b[i] / b[3] / 255), L = M.refLab(c); if (out.every(o => M.dE2000(M.refLab(o), L) > 9)) out.push(c); if (out.length === 6) break; }
    return out;
  }
  function shift(px, ps) {
    const e = Object.assign(env(), { amp: 1, gain: 0, lux: 0, cr: 0, mode: 'rel', head: headOf(MONITORS) }), css = v => R.p3 ? `color(display-p3 ${v.map(x => x.toFixed(4)).join(' ')})` : `rgb(${v.map(x => Math.round(x * 255)).join(' ')})`;
    const list = (byId(tab) ? [byId(tab)] : []).concat(MONITORS.filter(m => m.id !== tab)), bm = baseMon(), ref = M.setup(bm, bm === M.REF ? M.REF.def : setOf(bm), e, 0), q = list.map(m => M.setup(m, setOf(m), e, 0, ref));
    const row = (n, c) => `<tr><td>${n}</td>${q.map(p => `<td><div class="sw"><i style="--r:${css(M.host(ref, c))};--m:${css(M.host(p, c))}"></i><b>${tr(M.deltaE(p, c), 1)}</b></div></td>`).join('')}</tr>`, own = palette(px);
    const h = `<thead><tr><th class="name">Renk</th>${list.map(m => `<th>${short(m)}</th>`).join('')}</tr></thead><tbody>${own.length ? `<tr class="grp"><td colspan="5">Şu anki karede öne çıkanlar</td></tr>` + own.map(c => row(colorName(c), c)).join('') : ''}<tr class="grp"><td colspan="5">Ölçü renkleri</td></tr>${BASE.map(([n, ...c]) => row(n, c)).join('')}</tbody>`;
    if (h !== shiftHtml) { shiftHtml = h; $('stab').innerHTML = h; }
  }
  function shiftText() {
    const n = S.base === 'ref' ? 'Rec.709 referansı' : short(baseMon());
    $('shiftlead').textContent = `Her kutunun sol yarısı ${n}, sağ yarısı o monitör. Sayı ΔE2000 farkıdır: 1’in altı gözle pek ayrılmaz, 2–4 yan yana bakınca, 4’ün üstü ilk bakışta görünür.` + (S.native ? '' : ' Kalibre kipte doygun renkler eşleşir; HX3110’un kaydırılmış beyazı ve küçük siyah farkları kalır.');
  }

  // ---------- yan panel ----------
  const opt = (l, v, n) => l.map(x => `<option value="${x}"${String(x) === String(v) ? ' selected' : ''}>${n[x]}</option>`).join('');
  const sel = (id, t, l, v, n) => `<label class="sel"><span>${t}</span><select id="${id}">${opt(l, v, n)}</select></label>`;
  function panel() {
    const m = byId(tab), h = S.host; let a;
    if (m) {
      const s = S.mon[m.id];
      a = `<div><h2><small>${m.maker}</small>${m.name.replace('ColorEdge ', '')}</h2>
        <div class="big"><div><b id="rW"></b>beyaz, nit</div><div><b id="rB"></b>siyah, nit</div></div>
        <dl><dt>Panel</dt><dd>${m.panel}</dd><dt>Kontrast</dt><dd id="rC"></dd><dt>Siyaha gömülen sinyal</dt><dd id="rG"></dd><dt>Kare ortalaması (APL)</dt><dd id="rA"></dd><dt>Parlaklık sınırlayıcı</dt><dd id="rL"></dd></dl>
        <div class="set">${S.native ? sel('gamutn', 'Renk uzayı', ['native'], 'native', NAMES.gamut) : sel('gamut', 'Renk uzayı', m.gamuts, s.gamut, NAMES.gamut)}${sel('eotf', 'EOTF', m.eotfs, s.eotf, NAMES.eotf)}${sel('white', 'Beyaz noktası', m.whites, s.white, NAMES.white)}
        ${m.due ? sel('due', 'Homojenlik düzeltme (DUE)', m.due.map(d => d.id), s.due, Object.fromEntries(m.due.map(d => [d.id, `${d.name}, ${tr(d.cr, 0)}:1`]))) : ''}
        <label class="sel"><span>Parlaklık <b id="lwv">${s.lw} nit</b></span><input id="lw" type="range" min="50" max="400" step="10" value="${s.lw}"></label></div>
        ${S.native ? `<details><summary>Native renk noktaları${S.xy[m.id] ? ' (sizin ölçümünüz)' : ''}</summary><div class="xy">${['Kırmızı', 'Yeşil', 'Mavi'].map((n, i) => `<span>${n}</span>` + ['x', 'y'].map((a, j) => `<input id="xy${i}${j}" inputmode="decimal" aria-label="${n} ${a}" value="${tr(xyOf(m)[i][j], 4)}">`).join('')).join('')}</div>
        <p class="note" id="xynote">Kendi monitörünüzü bir kolorimetreyle ölçtüyseniz değerleri buraya yazın; simülasyon sizin cihazınıza göre çalışır.</p><button id="xyreset">Hazır değerlere dön</button></details>` : ''}
        <button id="reset">Ayarları fabrikaya döndür</button></div>`;
    } else {
      a = `<div><h2>Dört monitör, gerçek boy oranında</h2><p class="note">${S.native ? 'Aynı görüntü, her panelin Native ayarında. Kalibrasyon yok; gördüğünüz fark panelin kendi rengi.' : 'Dördü de Rec.709’a kalibre. Doygun renkler eşleşir; HX3110 beyazda, CG2700X siyahta ayrılır.'}</p>
        <dl><dt>${S.base === 'ref' ? 'Rec.709’dan' : toBase() + ' göre'} fark</dt><dd>ΔE</dd>${MONITORS.map(q => `<dt>${short(q)}</dt><dd data-de="${q.id}"></dd>`).join('')}</dl>
        <h3>Birbirlerinden farkı</h3><p class="note">Görüntünüzde ortalama ΔE. Birine basın, ikisi bölünmüş ekranda açılsın.</p>
        <div class="pairs">${PAIRS.map(([a, b]) => `<button data-pair="${a},${b}"><span>${short(byId(a))} – ${short(byId(b))}</span><b data-de="${a}-${b}"></b></button>`).join('')}</div><button id="resetall">Bütün ayarları fabrikaya döndür</button></div>`;
    }
    $('panel').innerHTML = a + `<div><h3>Sizin ekranınız</h3><div class="set">
      ${sel('hmode', 'Parlaklık eşleme', ['rel', 'abs'], h.mode, { rel: 'Göreli: beyaz = ekranınızın beyazı', abs: 'Mutlak: nit değerleri korunur' })}
      ${h.mode === 'abs' ? `<label class="sel"><span>Ekranınızın beyazı <b id="hnv">${h.nits} nit</b></span><input id="hn" type="range" min="80" max="1000" step="10" value="${h.nits}"></label>` : ''}
      ${sel('hcr', 'Kontrast', [0, 1000, 1500, 3000, 1000000], h.cr, { 0: 'Bilmiyorum', 1000: '1.000:1 (çoğu IPS)', 1500: '1.500:1', 3000: '3.000:1 (VA)', 1000000: 'OLED veya mini LED' })}
      ${sel('heotf', 'Eğri', ['srgb', '2.2', '2.4'], h.eotf, { srgb: 'sRGB, renk yönetimli', '2.2': 'Gamma 2.2', '2.4': 'Gamma 2.4' })}</div>
      <p class="note">${R && R.p3 ? 'Ekranınız P3 alanını gösteriyor; panellerin taşan doygunluğunun çoğunu görebilirsiniz.' : 'Ekranınız sRGB olarak algılandı. Rec.709 dışına taşan renkler kırpılır; gerçek fark ekranda gördüğünüzden büyüktür, ΔE’ye bakın.'}</p><p class="note" id="see"></p><p class="note" id="dec"></p></div>`;
    const on = (id, f) => { const e = $(id); if (e) e.addEventListener('input', () => { f(e.value); touch(); tags(); sync(); }); };
    for (const k of ['gamut', 'eotf', 'white', 'due']) on(k, v => { S.mon[tab][k] = v; });
    on('lw', v => { S.mon[tab].lw = +v; $('lwv').textContent = v + ' nit'; });
    on('hmode', v => { S.host.mode = v; panel(); $('hmode').focus(); }); on('hn', v => { S.host.nits = +v; $('hnv').textContent = v + ' nit'; });
    on('hcr', v => { S.host.cr = +v; }); on('heotf', v => { S.host.eotf = v; });
    if ($('reset')) $('reset').onclick = () => { S.mon[tab] = Object.assign({}, m.def); panel(); touch(); tags(); };
    document.querySelectorAll('[data-pair]').forEach(e => { e.onclick = () => { const [a, b] = e.dataset.pair.split(','); S.base = b; S.wipe = true; save(); location.hash = a; }; });
    if ($('resetall')) $('resetall').onclick = () => { MONITORS.forEach(q => { S.mon[q.id] = Object.assign({}, q.def); }); panel(); touch(); tags(); };
    if (m && S.native) {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) $('xy' + i + j).addEventListener('change', () => {
        const q = [0, 1, 2].map(a => [0, 1].map(b => parseFloat($('xy' + a + b).value.replace(',', '.'))));
        if (!okXY(q)) { $('xynote').textContent = 'Bu üç nokta geçerli bir renk üçgeni oluşturmuyor. Değerler 0 ile 0,85 arasında olmalı.'; return; }
        S.xy[m.id] = q; $('xynote').textContent = 'Simülasyon bu değerlerle çalışıyor.'; shiftDirty = true; touch(); sync();
      });
      $('xyreset').onclick = () => { delete S.xy[m.id]; shiftDirty = true; panel(); touch(); };
    }
    sync(); decodeLine(); tags();
  }
  function readouts(p) {
    if (!$('rW')) return;
    $('rW').textContent = nit(p.Lw * p.abl + p.refl); $('rB').textContent = nit(p.Lb * p.abl + p.refl);
    $('rC').textContent = tr(Math.round((p.Lw * p.abl + p.refl) / (p.Lb * p.abl + p.refl)), 0) + ':1';
    $('rG').textContent = 'ilk %' + tr(100 * M.buried(p.Lw, p.Lb + p.refl), 1); $('rA').textContent = '%' + tr(apl, 0);
    const m = byId(tab), l = $('rL'); l.className = p.abl < 1 ? 'alert' : '';
    l.textContent = !m.abl ? 'yok' : p.abl < 1 ? `%${tr((1 - p.abl) * 100, 0)} kısıyor` : `boşta (sınır ${nit(M.ablLimit(m, apl))} nit)`;
  }
  function sync() {
    const m = byId(tab) || byId('cg2700x'), p = params(m); readouts(p); chart();
    const cr = +S.host.cr, mine = 1 / cr, his = p.Lb / p.Lw, n = short(m);
    $('see').textContent = !cr ? 'Kontrastı seçerseniz oynatıcı ekranınızın kendi siyahını hesaptan düşer ve hangi farkı görebileceğinizi söyler.'
      : his > mine ? `Ekranınız ${n} siyahından daha koyuya inebiliyor. Siyah tabanını olduğu gibi görürsünüz.`
        : `Ekranınızın siyahı ${n} siyahından yaklaşık ${tr(mine / his, mine / his < 10 ? 1 : 0)} kat açık. Farkı gözle değil, gölge yükseltme ve piksel ölçerle okuyun.`;
  }

  // ---------- tarayıcının video çözme denetimi ----------
  let dec = 'Video çözme denetimi sürüyor.', raw = false;       // raw: videoyu ham düzlemlerden kendimiz çözeriz
  const decodeLine = () => { if ($('dec')) $('dec').textContent = dec; };
  async function planes(r, v) {                               // bir video karesini uploadYUV ile yükler; olmuyorsa false
    const f = new VideoFrame(v);
    try { if (!MP.Renderer.canYUV(f)) return false; const d = new Uint8Array(f.allocationSize()), L = await f.copyTo(d); r.uploadYUV(f, d, L); return true; } finally { f.close(); }
  }
  (async function check() {
    const C = MP.CHECK, v = document.createElement('video'), url = URL.createObjectURL(new Blob([Uint8Array.from(atob(C.webm), c => c.charCodeAt(0))], { type: 'video/webm' }));
    v.muted = true; v.playsInline = true; v.loop = true;
    try {
      const ready = new Promise((ok, no) => { v.onerror = () => no(new Error('vp9')); if (rvfc) v.requestVideoFrameCallback(ok); else v.onplaying = () => setTimeout(ok, 120); setTimeout(() => no(new Error('süre')), 6000); });
      v.src = url; await v.play(); await ready; v.pause();
      const r = new MP.Renderer(document.createElement('canvas'));
      const worst = () => Math.max(...C.want.map((w, i) => { const d = r.signal(1, 1, [(i + .5) / C.n, .5, 1e-4, 1e-4], [1, 0]); return Math.max(...w.map((x, k) => Math.abs(x - d[k]))); }));
      r.upload(v, 32 * C.n, 32); const a = worst(); let b = 99;
      if (a > 2 && window.VideoFrame && await planes(r, v)) b = worst();
      raw = b < a; MP.check = { direct: a, raw: b, use: raw ? 'raw' : 'direct' };
      const x = r.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
      dec = a <= 2 ? `Video çözme denetimi geçti: tarayıcı Rec.709 kod değerlerini en çok ${a} kod (8 bit) sapmayla veriyor.`
        : raw && b <= 2 ? `Tarayıcının kendi dönüşümü doygun renklerde ${a} kod sapıyor. Oynatıcı videoyu ham YCbCr verisinden kendisi çözüyor; sapma en çok ${b} kod.`
          : `Dikkat: bu tarayıcı Rec.709 videoyu ${Math.min(a, b)} koda kadar kaydırıyor. Güncel Chrome veya Edge deneyin.`;
      newFrame = true;
    } catch (e) { MP.check = { error: String(e) }; dec = 'Video çözme denetimi bu tarayıcıda yapılamadı.'; }
    URL.revokeObjectURL(url); decodeLine();
  })();

  // ---------- monitör bölümü ----------
  const link = k => `<a href="${SRC[k][1]}">${SRC[k][0]}</a>`;
  const CH = '<div class="chart"><h3>Siyaha yakın sinyalde camdan çıkan ışık</h3><p>Yatay: sinyal %. Dikey: nit, logaritmik. Bu bölümdeki ayarlarla.</p><svg id="svg" role="img" aria-label="Dört monitörün yüzde 0 ile 10 sinyal arasında verdiği ışık"></svg><div id="tip" hidden></div><details><summary>Tablo olarak göster</summary><div class="scroll"><table class="n" id="ctab"></table></div></details></div>';
  function about() {
    const m = byId(tab);
    shiftText();
    if (m) $('about').innerHTML = `${S.native ? `<h2>${short(m)}, kendi renginde</h2><p class="lead">${m.native.text}</p>` : `<h2>${short(m)}, SDR Rec.709’da</h2><p class="lead">${m.lead}</p>`}
      <div class="two"><div>${S.native ? `<p class="pt"><b>Rec.709’a ayarlandığında</b>${m.lead}</p>` : ''}${m.points.map(([a, b]) => `<p class="pt"><b>${a}</b>${b}</p>`).join('')}</div>${CH}</div>
      <div class="spec"><h3>Teknik veriler ve kaynakları</h3><table><thead><tr><th>Özellik</th><th>Değer</th><th>Dayanak</th></tr></thead><tbody>${m.spec.map(([a, b, k, s]) => `<tr><td>${a}</td><td>${b}</td><td><span class="k ${k}">${NAMES.kind[k]}</span> ${link(s)}</td></tr>`).join('')}</tbody></table>
      <p class="note">Üreticilerin sayfaları arama dizini üzerinden okundu. Satın alma veya teslim kararı vermeden önce bağlantılardaki güncel belgeyi açın.</p></div>`;
    else {
      const row = (t, f) => `<tr><th class="name">${t}</th>${MONITORS.map(q => `<td>${f(q)}</td>`).join('')}</tr>`, sp = (q, ...k) => { const s = q.spec.find(x => k.includes(x[0])); return s ? s[1] : 'yayımlanmamış'; };
      $('about').innerHTML = (S.native ? `<h2>Kendi renginde Rec.709’dan en çok CG2700X ayrılır</h2>
        <p class="lead">Aynı sinyal, dört panelin Native ayarında farklı doygunluk ve tonla çıkar. Fark en çok doygun renklerde ve tendedir. HX3110 ile CG1 için aynı ana renkler (DCI-P3) kabul edildi; ikisini Sony’nin kaydırdığı D65 beyazı ayırır. Bu fark beyazda ve açık grilerde en büyüktür, doygun renklerde kaybolur.</p>
        <div class="four">${MONITORS.map(q => `<p><b>${short(q)}.</b> ${q.native.text}</p>`).join('')}</div>` : '') + `<h2>Rec.709’a ayarlandığında HX3110 beyazda, CG2700X siyahta ayrılır</h2>
        <p class="lead">Dördü de Rec.709’u tam kapsar ve fabrika ayarında 100 nit, D65, gamma 2.4 hedefler; doygun renkler bu yüzden aynı çıkar. Sony yalnız D65’i kaydırılmış bir noktada tutar. Kalan fark siyah tabanı, tam parlak karede parlaklığın düşüp düşmediği ve kadrajdır.</p>
        <div class="two">${CH}<div class="spec" style="margin:0"><h3>Dayanağı en zayıf değerler</h3>
        <p class="pt"><b>Native renk noktaları</b>Yalnız CG2700X’inki kendi cihaz verisinden. XMP310 için aynı boyda QD-OLED kullanan modeller, HX3110 ile CG1 için DCI-P3 kabul edildi.</p>
        <p class="pt"><b>XMP310 beyazı</b>FSI fabrika beyazının xy değerini yayımlamıyor; standart D65 kabul edildi.</p><p class="pt"><b>HX3110 siyahı</b>Sony kontrast oranı yayımlamıyor; önceki modelin değeri kullanıldı.</p><p class="pt"><b>CG1 fabrika ayarı</b>CG1 kılavuzuna ulaşılamadı; 100 nit, D65 ve 2.4 kardeş model CG2700S’in kılavuzundan geliyor.</p><p class="pt"><b>Yansıma</b>Yalnız FSI yayımlıyor (%1,1). Yapay fark yaratmamak için dördünde de aynı değer kullanılıyor.</p></div></div>
        <div class="spec cmpw"><h3>Yan yana</h3><div class="scroll"><table class="cmp"><thead><tr><th></th>${MONITORS.map(q => `<th>${q.maker}<br>${short(q)}</th>`).join('')}</tr></thead><tbody>
        ${row('Panel', q => q.panel)}${row('Boyut', q => tr(q.diag, 1) + ' inç')}${row('Çözünürlük', q => q.px.join(' × '))}${row('Tepe parlaklık', q => sp(q, 'Tepe parlaklık', 'Parlaklık'))}${row('100 nit’te siyah', q => nit(M.blackOf(q, q.def)) + ' nit' + (q.black.guess ? ' (varsayım)' : ''))}${row('Tam beyazda sınır', q => q.abl ? nit(q.abl.full) + ' nit' : 'yok (ABL yok)')}${row('Native renk noktaları', q => q.native.xy.map((c, i) => 'KYM'[i] + ' ' + c.map(v => tr(v, 3)).join(' ')).join('<br>') + (q.spec.find(x => x[0].startsWith('Native renk'))[2] === 'v' ? '<br>(kabul)' : ''))}${row('Rec.709 hedefi', () => '100 nit, D65, gamma 2.4')}${row('D65 beyazı (xy)', q => M.WHITES[q.def.white].map(v => tr(v, 4)).join(' ') + (q.def.white === 'D65S' ? ' (Sony ofseti)' : q.id === 'xmp310' ? ' (kabul)' : ''))}${row('UHD görüntüde yan boşluk', q => q.px[0] > 3840 ? '128 + 128 piksel' : 'yok')}${row('Kendi araçları', q => sp(q, 'Kendi araçları'))}</tbody></table></div></div>`;
    }
    chart();
  }

  // ---------- grafik ----------
  function chart() {
    const svg = $('svg'); if (!svg) return;
    const W = svg.clientWidth, H = svg.clientHeight, L = 58, Rr = 14, T = 10, B = 34, X = v => L + v / .1 * (W - L - Rr), lo = -4, hi = 0, Y = n => T + (hi - Math.max(lo, Math.log10(n))) / (hi - lo) * (H - T - B);
    if (W < 50) return;
    const ps = MONITORS.map(m => ({ m, p: params(m) })), f = (p, v) => M.eotf(p.e, v) * p.abl + p.refl, ideal = v => 100 * Math.pow(v, 2.4);
    const path = (g, a) => { let d = ''; for (let i = a || 0; i <= 100; i++) d += (d ? 'L' : 'M') + X(i / 1000).toFixed(1) + ' ' + Y(Math.min(1, g(i / 1000))).toFixed(1); return d; };
    let s = '';
    for (const [n, t] of [[1, '1'], [.1, '0,1'], [.01, '0,01'], [.001, '0,001'], [.0001, '0,0001']]) s += `<line x1="${L}" x2="${W - Rr}" y1="${Y(n)}" y2="${Y(n)}" stroke="#333"/><text x="${L - 8}" y="${Y(n) + 5}" text-anchor="end">${t}</text>`;
    for (const v of [0, .02, .04, .06, .08, .1]) s += `<text x="${X(v)}" y="${H - 8}" text-anchor="${v ? v === .1 ? 'end' : 'middle' : 'start'}">%${v * 100}</text>`;
    s += `<path d="${path(ideal, 4)}" fill="none" stroke="#ababab" stroke-width="1.5" stroke-dasharray="6 4"/>`;
    const act = byId(tab); for (const { m, p } of [...ps].sort((a, b) => (a.m === act) - (b.m === act))) s += `<path d="${path(v => f(p, v))}" fill="none" stroke="${!act || m === act ? '#fff' : '#7d7d7d'}" stroke-width="${m === act ? 2.5 : 2}" stroke-linejoin="round"/>`;
    const cg = f(ps[2].p, .004), on = q => !act || q === act ? ' class="a"' : '';
    s += `<text x="${L + 8}" y="${Y(cg) - 9}"${on(byId('cg2700x'))}>CG2700X</text><text x="${X(.019)}" y="${Y(.0019)}"${act && act.id !== 'cg2700x' ? ' class="a"' : !act ? ' class="a"' : ''}>HX3110, CG1, XMP310</text>`;
    s += `<text x="${W - Rr}" y="${Y(.00022)}" text-anchor="end">kesikli: kusursuz 2.4, sıfır siyah</text><line id="cur" y1="${T}" y2="${H - B}" stroke="#ddd" hidden/><rect id="hit" x="${L}" y="${T}" width="${W - L - Rr}" height="${H - T - B}" fill="transparent"/>`;
    svg.innerHTML = s;
    const tip = $('tip'), cur = $('cur');
    $('hit').onpointermove = e => {
      const r = svg.getBoundingClientRect(), v = Math.round(Math.min(.1, Math.max(0, (e.clientX - r.left - L) / (W - L - Rr) * .1)) * 1000) / 1000;
      cur.removeAttribute('hidden'); cur.setAttribute('x1', X(v)); cur.setAttribute('x2', X(v)); tip.hidden = false;
      tip.innerHTML = `<b>Sinyal %${tr(v * 100, 1)}</b><br>` + ps.map(q => `${short(q.m)}: ${nit(f(q.p, v))} nit`).join('<br>') + `<br>Kusursuz 2.4: ${nit(ideal(v))} nit`;
      const tx = X(v) + 14; tip.style.left = (tx + tip.offsetWidth > W ? X(v) - tip.offsetWidth - 14 : tx) + 'px'; tip.style.top = svg.offsetTop + 14 + 'px';
    };
    $('hit').onpointerleave = () => { tip.hidden = true; cur.setAttribute('hidden', ''); };
    $('ctab').innerHTML = `<thead><tr><th>Sinyal</th>${ps.map(q => `<th>${short(q.m)}</th>`).join('')}<th>Kusursuz 2.4</th></tr></thead><tbody>${[0, .01, .02, .03, .05, .1].map(v => `<tr><td>%${v * 100}</td>${ps.map(q => `<td>${nit(f(q.p, v))}</td>`).join('')}<td>${nit(ideal(v))}</td></tr>`).join('')}</tbody>`;
  }

  // ---------- arayüz ----------
  const HEAT = [['#1c1c1c', '1 altı, ayrılmaz'], ['#4a2b17', '1–2'], ['#8a4512', '2–4'], ['#d16b0f', '4–6'], ['#ffad3d', '6–9'], ['#ffedbf', '9 üstü']];
  const ZONES = [['#1a1a1f', '0,01 altı'], ['#5c299e', '0,01–0,05'], ['#2140d9', '0,05–0,2'], ['#0d8ccc', '0,2–1'], ['#1a8059', '1–5'], ['#595959', '5–15'], ['#8c8c8c', '15–35'], ['#c7c7c7', '35–60'], ['#f2d940', '60–90'], ['#e63826', '90 üstü']];
  function ui() {
    const vid = src.kind === 'vid', an = src.kind === 'pat' && src.p && src.p.anim, run = vid ? !video.paused : an && playing;
    $('playicon').setAttribute('d', run ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z');
    for (const id of ['play', 'prev', 'next']) $(id).disabled = !vid && !an;
    $('tc').hidden = !vid && !an;
    document.querySelectorAll('.vid').forEach(e => { e.hidden = !vid; });
    $('dur').textContent = vid && isFinite(video.duration) ? tc(video.duration, fps()) : '';
    $('gainv').textContent = S.gain ? `+${S.gain} durak` : '0 durak'; $('luxv').textContent = S.lux + ' lüks';
    $('ampv').textContent = S.amp === 1 ? '1×, gerçek' : tr(S.amp, 1) + '×'; $('mnat').setAttribute('aria-pressed', S.native); $('mcal').setAttribute('aria-pressed', !S.native); $('cmpwrap').setAttribute('aria-pressed', S.wipe);
    $('legend').hidden = !S.view; if (S.view) $('legend').innerHTML = (S.view === 3 ? HEAT : ZONES).map(([c, t]) => `<span style="--c:${c}">${t}</span>`).join('') + `<span style="--c:transparent">${S.view === 3 ? 'birim: ΔE2000, ' + (S.base === 'ref' ? 'Rec.709 referansına' : toBase() + '') + ' göre' : 'birim: nit'}</span>`;
    const b = []; if (!S.view && S.amp !== 1) b.push(`Renk farkı ${tr(S.amp, 1)} kat büyütüldü`); if (!S.view && S.gain) b.push(`Gölgeler +${S.gain} durak açıldı`); if (b.length) b.push('Monitör gerçekte böyle görünmez');
    $('fsicon').setAttribute('d', $('playicon').getAttribute('d')); $('fsplay').hidden = !vid && !an; $('fswipe').hidden = tab === QUAD; $('fswipe').setAttribute('aria-pressed', S.wipe);
    const note = S.view === 3 ? ['Renk farkı haritası: koyu yer aynı, açık yer farklı'] : S.view === 1 ? ['Işık haritası'] : b; $('fsnote').textContent = note.join('. '); $('fsnote').hidden = !note.length;
    $('badge').textContent = b.join('. '); $('badge').hidden = !b.length;
    layout();
  }
  function route() {
    const h = location.hash.slice(1), old = tab; tab = byId(h) ? h : QUAD;
    $('tabs').innerHTML = [[QUAD, 'Dördü yan yana']].concat(MONITORS.map(m => [m.id, (m.id === 'xmp310' ? 'FSI' : m.maker) + ' ' + short(m)])).map(([i, n]) => `<a href="#${i}"${i === tab ? ' aria-current="page"' : ''}>${n}</a>`).join('');
    shiftDirty = true; const nav = $('tabs'), cur = nav.querySelector('[aria-current]'); nav.scrollLeft = cur.offsetLeft - nav.offsetLeft - 40;
    $('cmpwrap').hidden = tab === QUAD; $('base').value = S.base;
    $('fstabs').innerHTML = [[QUAD, 'Dördü']].concat(MONITORS.map(m => [m.id, short(m).replace('BVM-', '')])).map(([i, n]) => `<button data-tab="${i}" aria-pressed="${i === tab}">${n}</button>`).join('');
    panel(); about(); ui(); dirty = scopeDirty = true; if (old !== tab && !fs) scrollTo(0, 0);
  }

  $('src').innerHTML = PATTERNS.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
  for (const id of ['file', 'gal']) {
    $(id).onclick = e => { e.target.value = ''; };                  // aynı dosya yeniden seçilebilsin
    $(id).onchange = e => { const f = e.target.files[0]; if (f) openFile(f); else say('Telefon dosyayı sayfaya vermedi. Yeniden seçin.', true); };
  }
  const muteText = () => { $('mute').textContent = video.muted ? 'Sesi aç' : 'Sesi kapat'; };
  $('mute').onclick = () => { video.muted = !video.muted; if (!video.muted && video.paused) video.play().catch(() => {}); }; video.addEventListener('volumechange', muteText); muteText();
  $('src').onchange = e => { if (e.target.value === 'file') { if (src.last) { src = src.last; size = src.sz; if (src.kind === 'img' && R) R.upload(src.el, ...size); newFrame = true; ui(); touch(); } } else { const keep = src.kind !== 'pat' ? Object.assign(src, { sz: size }) : src.last; pattern(e.target.value); src.last = keep; } };
  $('play').onclick = togglePlay; $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
  $('seek').oninput = e => { if (video.duration) video.currentTime = e.target.value / 1000 * video.duration; };
  $('rate').onchange = e => { video.playbackRate = +e.target.value; }; $('vol').oninput = e => { video.volume = +e.target.value; }; $('fps').onchange = ui;
  $('loop').onclick = e => { video.loop = !video.loop; e.currentTarget.setAttribute('aria-pressed', video.loop); };
  // ---------- tam ekran ----------
  let byTurn = false, barT = 0;                               // byTurn: telefon yan çevrildiği için açıldı
  const nativeOn = () => document.fullscreenElement || document.webkitFullscreenElement;
  function bar(on) { clearTimeout(barT); $('fsbar').hidden = !on; if (on) barT = setTimeout(() => bar(false), 4000); }
  function setFull(on, turn) {
    fs = on; byTurn = on && !!turn; bar(on); ui(); chart(); scopeDirty = true;
    if (!on && nativeOn()) { const x = document.exitFullscreen || document.webkitExitFullscreen; Promise.resolve(x.call(document)).catch(() => {}); }
  }
  function goFull() {
    if (fs) return setFull(false);
    setFull(true);                                            // önce sayfayı kapla; tarayıcı izin verirse kendi çubuklarını da gizlesin
    const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen;
    if (f) try { Promise.resolve(f.call(d)).catch(() => {}); } catch (e) { /* sayfa içi tam ekran yeter */ }
  }
  $('full').onclick = $('fsopen').onclick = goFull; $('fsclose').onclick = () => setFull(false);
  let hadNative = false; for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { const on = !!nativeOn(); if (hadNative && !on && fs) setFull(false); hadNative = on; layout(); });
  $('fsplay').onclick = togglePlay; $('fsseek').oninput = e => { if (video.duration) video.currentTime = e.target.value / 1000 * video.duration; };
  $('fswipe').onclick = () => { S.wipe = !S.wipe; ui(); touch(); }; $('fstabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) location.hash = b.dataset.tab; };
  for (const n of ['pointerdown', 'input', 'click']) $('fsbar').addEventListener(n, () => bar(true));
  const side = matchMedia('(orientation: landscape) and (max-height: 500px)');
  const turned = () => {                                      // telefonu yan çevirmek tam ekranı açar, geri çevirmek kapatır
    if (!coarse.matches || /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName) && /text|decimal/.test(document.activeElement.inputMode || document.activeElement.type)) return;
    if (side.matches && !fs) setFull(true, true); else if (!side.matches && fs && byTurn) setFull(false);
  };
  side.addEventListener('change', turned); addEventListener('resize', () => { if (fs) layout(); });
  const bind = (id, k, num) => { const e = $(id); e.value = S[k]; e.addEventListener('input', () => { S[k] = num ? +e.value : e.value; if (id === 'lux') { tags(); sync(); } ui(); touch(); }); };
  bind('chan', 'chan', 1); bind('gain', 'gain', 1); bind('lux', 'lux', 1); bind('zoom', 'zoom', 1); bind('mark', 'mark'); bind('range', 'range'); bind('wmode', 'wmode'); bind('view', 'view', 1); bind('amp', 'amp', 1);
  $('base').innerHTML = '<option value="ref">Rec.709 referansı</option>' + MONITORS.map(m => `<option value="${m.id}">${short(m)}</option>`).join('');
  $('base').addEventListener('input', e => { S.base = e.target.value; panel(); shiftText(); ui(); touch(); });
  $('cmpwrap').onclick = () => { S.wipe = !S.wipe; ui(); touch(); };
  const kind = n => { S.native = n; panel(); about(); ui(); touch(); }; $('mnat').onclick = () => kind(true); $('mcal').onclick = () => kind(false);

  // Bölme çizgisi
  const wp = $('wipe'), setSplit = v => { S.split = Math.min(1, Math.max(0, v)); overlay(); touch(); };
  wp.onpointerdown = e => { wp.setPointerCapture(e.pointerId); wp.onpointermove = q => setSplit((loc(q)[0] - cells[0].x) / cells[0].w); };
  wp.onpointerup = wp.onpointercancel = () => { wp.onpointermove = null; };
  wp.onkeydown = e => { const d = { ArrowLeft: -.02, ArrowRight: .02 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); setSplit(S.split + d); } };

  // Ölçer ve kaydırma
  const uvOf = e => { const t = e.target.closest('.scr'); if (!t) return null; const c = cells[+t.dataset.i], [x, y] = loc(e), z = zoomRect(), u = ((x - c.x) / c.w - c.img[0]) / c.img[2], v = ((y - c.y) / c.h - c.img[1]) / c.img[3]; return u < 0 || v < 0 || u > 1 || v > 1 ? null : [z[0] + u * z[2], z[1] + v * z[3], c.w * c.img[2], c.h * c.img[3]]; };
  let drag = null, panned = false;
  $('cells').addEventListener('pointerdown', e => { const p = uvOf(e), [x, y] = loc(e); if (p) drag = { x, y, cx: zoomRect()[0] + .5 / S.zoom, cy: zoomRect()[1] + .5 / S.zoom, p, moved: false }; });
  addEventListener('pointermove', e => {
    const [x, y] = drag ? loc(e) : [0, 0];
    if (drag && S.zoom > 1 && (drag.moved || Math.hypot(x - drag.x, y - drag.y) > 4)) { drag.moved = true; S.cx = drag.cx - (x - drag.x) / drag.p[2] / S.zoom; S.cy = drag.cy - (y - drag.y) / drag.p[3] / S.zoom; overlay(); touch(); return; }
    if (e.target.closest && e.target.closest('.scr')) { const p = uvOf(e); if (p) probe(p); }
  });
  addEventListener('pointerup', () => { panned = !!drag && drag.moved; if (drag && !drag.moved && !fs) { S.pin = [drag.p[0], drag.p[1]]; overlay(); touch(); } drag = null; });

  // Sürükle bırak
  const st = $('stage');
  st.addEventListener('click', e => { if (fs && !panned && !e.target.closest('button,input,#wipe,#fsbar')) bar($('fsbar').hidden); });
  for (const n of ['dragenter', 'dragover']) document.addEventListener(n, e => { e.preventDefault(); st.classList.add('drop'); });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) st.classList.remove('drop'); });
  document.addEventListener('drop', e => { e.preventDefault(); st.classList.remove('drop'); openFile(e.dataTransfer.files[0]); });

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && fs) return setFull(false);
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key, m = '12345'.indexOf(k);
    if (k === ' ' && !/BUTTON|SUMMARY|A/.test(e.target.tagName)) togglePlay(); else if (k === 'ArrowLeft') step(-1); else if (k === 'ArrowRight') step(1);
    else if (/^j$/i.test(k)) jump(-5); else if (/^k$/i.test(k)) togglePlay(); else if (/^l$/i.test(k)) jump(5); else if (/^f$/i.test(k)) goFull(); else if (/^n$/i.test(k)) kind(!S.native);
    else if (m >= 0) location.hash = m < 4 ? MONITORS[m].id : QUAD; else return;
    e.preventDefault();
  });

  let busy = false;
  function grab() {
    if (busy || !R) return; newFrame = false; const done = () => { dirty = scopeDirty = true; };
    if (!raw) { R.upload(video, ...size); return done(); }
    busy = true; const me = job, late = new Promise((ok, no) => setTimeout(() => no(new Error('süre')), 1500));   // copyTo takılırsa doğrudan yüklemeye dön
    Promise.race([planes(R, video), late]).then(ok => { if (src.kind !== 'vid' || job !== me) return; if (!ok) { R.upload(video, ...size); } done(); }).catch(() => { raw = false; if (src.kind === 'vid' && job === me) { R.upload(video, ...size); done(); } }).finally(() => { busy = false; });
  }
  let scopeT = 0, animT = 0;
  function loop(now) {
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (src.kind === 'pat' && src.p.anim && playing && !document.hidden) { clock += dt; if (now - animT > 40) { animT = now; drawPattern(); } }
    if (src.kind === 'vid' && rvfc && now - vfT > 400 && video.currentTime !== vfC) { vfC = video.currentTime; newFrame = true; }   // kare bildirimi gelmiyorsa zamana bak
    if (src.kind === 'vid' && (newFrame || (!rvfc && !video.paused)) && video.readyState >= 2) grab();
    if (dirty) { dirty = false; render(); }
    if (scopeDirty && now - scopeT > 140) { scopeT = now; scopeDirty = false; measure(); }
    if (src.kind === 'vid') { $('tc').textContent = tc(video.currentTime, fps()); if (video.duration) for (const id of ['seek', 'fsseek']) if (document.activeElement !== $(id) || !video.paused) $(id).value = 1000 * video.currentTime / video.duration; }
    else $('tc').textContent = src.kind === 'pat' && src.p.anim ? tc(clock, 24) : '00:00:00:00';
    requestAnimationFrame(loop);
  }

  addEventListener('scroll', () => { scopeDirty = true; }, { passive: true });
  addEventListener('hashchange', route);
  const ro = new ResizeObserver(() => { layout(); chart(); scopeDirty = true; }); ro.observe(st);
  src.p = PATTERNS.find(p => p.id === S.pat) || PATTERNS[0];
  route(); pattern(S.pat); turned(); requestAnimationFrame(loop);
  MP.app = { get S() { return S; }, get stats() { return stats; }, kind, get R() { return R; }, get cells() { return cells; }, get src() { return src; }, video, params, render, layout, get full() { return fs; }, get rot() { return rot; }, openFile, pattern, touch, env, get size() { return size; }, get fps() { return fpsAuto; } };
})();
