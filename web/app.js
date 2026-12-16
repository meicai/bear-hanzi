/* ============================================================
 * 小熊汉字笔顺 · 网页版应用逻辑 (app.js)
 * ============================================================ */
'use strict';
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const Core = window.BearCore;

/* ---------------- 通用工具 ---------------- */
let toastTimer = null;
function toast(msg, ms) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), ms || 2600);
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
function showProgress(text) { $('#progress').classList.remove('hidden'); setProgress(text, 0); }
function setProgress(text, ratio) { $('#progressText').textContent = text; $('#progressBar').style.width = Math.round(ratio * 100) + '%'; }
function hideProgress() { $('#progress').classList.add('hidden'); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const isHanzi = ch => /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(ch);

/* ---------------- 数据按需加载（script 注入，file:// 可用；慢网络多源回退） ---------------- */
const chunkCache = Object.create(null);
const chunkLoading = Object.create(null);
const chunkFailed = Object.create(null);
window.__hzChunk = function (id, part) { Object.assign(chunkCache, part); };
/* GitHub Pages 在部分网络下大文件极慢；jsDelivr 镜像本仓库作为回退源。
   本地/file:// 优先相对路径（离线可用）；github.io 上优先 CDN。 */
const CDN_BASES = [
  'https://cdn.jsdelivr.net/gh/meicai/bear-hanzi@main/web/',
  'https://fastly.jsdelivr.net/gh/meicai/bear-hanzi@main/web/',
  'https://testingcf.jsdelivr.net/gh/meicai/bear-hanzi@main/web/',
];
function injectScript(src, timeoutMs) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    let settled = false;
    const finish = ok => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      s.onload = s.onerror = null;
      if (ok) res();
      else { s.remove(); rej(new Error('加载失败：' + src)); }
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    s.onload = () => finish(true);
    s.onerror = () => finish(false);
    s.src = src;
    document.head.appendChild(s);
  });
}
function loadChunk(id) {
  if (chunkLoading[id]) return chunkLoading[id];
  const file = 'data/chunk-' + String(id).padStart(2, '0') + '.js';
  const onPages = /github\.io$/.test(location.hostname);
  const sources = onPages
    ? CDN_BASES.map(b => b + file).concat([file])
    : [file].concat(navigator.onLine === false ? [] : CDN_BASES.map(b => b + file));
  chunkLoading[id] = (async () => {
    for (const src of sources) {
      try { await injectScript(src, 8000); delete chunkFailed[id]; return true; }
      catch (e) { /* 换下一个源重试 */ }
    }
    delete chunkLoading[id]; /* 允许下次查询重试 */
    chunkFailed[id] = true;
    return false;
  })();
  return chunkLoading[id];
}
async function ensureChars(chars) {
  const list = [...new Set(chars)];
  const ids = [...new Set(list.filter(c => window.HANZI_INDEX[c] != null && !chunkCache[c]).map(c => window.HANZI_INDEX[c]))];
  let slowTimer = null;
  if (ids.length) slowTimer = setTimeout(() => toast('字库加载中…网络较慢时请稍候', 6000), 1200);
  try { await Promise.all(ids.map(loadChunk)); }
  finally { clearTimeout(slowTimer); }
  const out = {}, missing = [], failed = [];
  for (const c of list) {
    if (chunkCache[c]) out[c] = chunkCache[c];
    else {
      missing.push(c);
      if (window.HANZI_INDEX[c] != null && chunkFailed[window.HANZI_INDEX[c]]) failed.push(c);
    }
  }
  return { data: out, missing, failed };
}

/* ---------------- BMP 编码（24 位无损，白底） ---------------- */
function canvasToBmp(canvas) {
  const w = canvas.width, h = canvas.height;
  const img = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const rowSize = Math.ceil(w * 3 / 4) * 4;
  const dataSize = rowSize * h;
  const buf = new Uint8Array(54 + dataSize);
  const dv = new DataView(buf.buffer);
  buf[0] = 0x42; buf[1] = 0x4D;
  dv.setUint32(2, 54 + dataSize, true);
  dv.setUint32(10, 54, true);
  dv.setUint32(14, 40, true);
  dv.setInt32(18, w, true); dv.setInt32(22, h, true);
  dv.setUint16(26, 1, true); dv.setUint16(28, 24, true);
  dv.setUint32(34, dataSize, true);
  dv.setInt32(38, 3780, true); dv.setInt32(42, 3780, true);
  let p = 54;
  for (let y = h - 1; y >= 0; y--) {
    const row = p;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, a = img[i + 3] / 255;
      buf[p++] = Math.round(img[i + 2] * a + 255 * (1 - a));
      buf[p++] = Math.round(img[i + 1] * a + 255 * (1 - a));
      buf[p++] = Math.round(img[i] * a + 255 * (1 - a));
    }
    while (p - row < rowSize) buf[p++] = 0;
  }
  return new Blob([buf], { type: 'image/bmp' });
}

/* ---------------- ZIP（store 无压缩，含 CRC32） ---------------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data, crc = crc32(data);
    const lh = new Uint8Array(30 + name.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true);
    dv.setUint16(8, 0, true); dv.setUint16(10, dosTime, true); dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true); dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
    dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
    lh.set(name, 30);
    parts.push(lh, data);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, dosTime, true); cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + data.length;
  }
  const centralSize = central.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
  return new Blob([...parts, ...central, eocd], { type: 'application/zip' });
}
async function canvasToU8(canvas, type) {
  if (type === 'bmp') return new Uint8Array(await canvasToBmp(canvas).arrayBuffer());
  const blob = await new Promise(r => canvas.toBlob(r, type === 'jpg' ? 'image/jpeg' : 'image/png', 0.92));
  return new Uint8Array(await blob.arrayBuffer());
}

/* ---------------- 导出画布构建 ---------------- */
function makeExportCanvas(w, h, scale, whiteBg) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  if (whiteBg) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
  return { canvas: c, ctx };
}
function radioVal(name) { const el = document.querySelector(`input[name="${name}"]:checked`); return el ? el.value : null; }
function imgOpts() { return { type: radioVal('imgType'), dpi: +radioVal('dpi') }; }
async function saveCanvas(canvas, baseName, type) {
  const ext = type === 'jpg' ? 'jpg' : type;
  if (type === 'bmp') download(canvasToBmp(canvas), baseName + '.bmp');
  else {
    const blob = await new Promise(r => canvas.toBlob(r, type === 'jpg' ? 'image/jpeg' : 'image/png', 0.92));
    download(blob, baseName + '.' + ext);
  }
}

/* ============================================================
 * 标签页 1：学汉字笔顺
 * ============================================================ */
const bi = {
  chars: [], cur: 0, layout: null, items: [],
  anim: null, raf: 0, lastT: 0, pauseUntil: 0,
};
const stage = $('#stage'), stageCtx = stage.getContext('2d');

function biOpts() {
  const fontSize = +$('#fontSize').value;
  return {
    mode: radioVal('splitMode'),
    fg: $('#fgColor').value,
    trace: $('#traceColor').value,
    gapX: +$('#gapX').value, gapY: +$('#gapY').value,
    gridType: $('#gridType').value, gridStyle: $('#gridStyle').value, gridColor: $('#gridColor').value,
    cellSize: Math.round(fontSize * 1.34),
    perRow: +$('#perRow').value,
    outline: $('#showOutline').checked,
    pad: 16,
  };
}
function queryChars() {
  return [...$('#hanziInput').value].filter(isHanzi);
}
async function doQuery(singleChar) {
  const all = queryChars();
  if (!all.length) { toast('请输入至少一个汉字'); return; }
  bi.chars = all;
  if (singleChar == null) bi.cur = 0;
  else bi.cur = Math.max(0, Math.min(all.length - 1, singleChar));
  const showChars = radioVal('queryType') === 'sheet' && singleChar == null ? all : [all[bi.cur]];
  const { data, missing, failed } = await ensureChars(showChars);
  if (failed && failed.length) toast('网络原因加载失败：' + failed.join('、') + '，请检查网络后重试', 4000);
  else if (missing.length) toast('字库暂未收录：' + missing.join('、'), 3500);
  bi.items = showChars.filter(c => data[c]).map(c => ({ ch: c, data: data[c] }));
  $('#charPos').textContent = all.length > 1 ? `第 ${bi.cur + 1} / ${all.length} 字：${all[bi.cur]}` : '';
  $('#stageEmpty').classList.add('hidden');
  stopAnim();
  if (radioVal('queryType') === 'sheet') renderSheetView();
  else startAnim();
}
function renderSheetView() {
  $('#animBar').classList.add('hidden');
  const o = biOpts();
  bi.layout = Core.layoutSheet(bi.items, o);
  const dpr = window.devicePixelRatio || 1;
  stage.width = Math.round(bi.layout.width * dpr);
  stage.height = Math.round(bi.layout.height * dpr);
  stage.style.width = bi.layout.width + 'px';
  stageCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  stageCtx.clearRect(0, 0, bi.layout.width, bi.layout.height);
  Core.renderSheet(stageCtx, bi.layout, o);
}
/* ---- 动画演示 / 逐笔显示 ---- */
function animSize() {
  const wrap = $('#stageScroll');
  const fs = document.fullscreenElement === $('#stageWrap');
  const W = fs ? window.innerWidth - 40 : Math.min(wrap.clientWidth - 24, 760);
  const H = fs ? window.innerHeight - 110 : Math.min(W, window.innerHeight * 0.56);
  return { W: Math.max(280, W), H: Math.max(280, H) };
}
function startAnim() {
  if (!bi.items.length) return;
  $('#animBar').classList.remove('hidden');
  const item = bi.items[0];
  bi.anim = { data: item.data, ch: item.ch, idx: 0, progress: 0, playing: true, done: false };
  bi.lastT = 0; bi.pauseUntil = 0;
  $('#btnPlay').textContent = '⏸ 暂停';
  sizeAnimCanvas();
  cancelAnimationFrame(bi.raf);
  bi.raf = requestAnimationFrame(animTick);
}
function sizeAnimCanvas() {
  const { W, H } = animSize();
  const dpr = window.devicePixelRatio || 1;
  stage.width = Math.round(W * dpr); stage.height = Math.round(H * dpr);
  stage.style.width = W + 'px'; stage.style.height = H + 'px';
  stageCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (bi.anim) drawAnimFrame();
}
function strokeDuration(idx) {
  const med = bi.anim.data.m[idx] || [];
  let len = 0;
  for (let i = 1; i < med.length; i++) len += Math.hypot(med[i][0] - med[i - 1][0], med[i][1] - med[i - 1][1]);
  return Math.max(360, Math.min(1300, 300 + len * 0.85));
}
function drawAnimFrame() {
  const a = bi.anim; if (!a) return;
  const { W, H } = animSize();
  const o = biOpts();
  const stepMode = radioVal('queryType') === 'step';
  Core.renderAnimFrame(stageCtx, W, H, a.data, {
    fg: o.fg, trace: o.trace, gridType: o.gridType, gridStyle: o.gridStyle, gridColor: o.gridColor,
    mode: o.mode === 'trace' ? 'trace' : (o.mode === 'follow' ? 'follow' : 'cumulative'),
    outline: o.outline,
    upto: stepMode ? a.idx + (a.progress >= 1 ? 1 : 0) : a.idx + 1,
    anim: stepMode ? null : { index: a.idx, progress: a.progress },
    background: '#ffffff',
  });
  const n = a.data.s.length;
  $('#strokeInfo').textContent = `「${a.ch}」 第 ${Math.min(a.idx + 1, n)} / ${n} 笔` + (a.done ? ' · 书写完成 ✓' : '');
}
function animTick(t) {
  const a = bi.anim; if (!a) return;
  if (!bi.lastT) bi.lastT = t;
  const dt = t - bi.lastT; bi.lastT = t;
  const stepMode = radioVal('queryType') === 'step';
  if (a.playing && !a.done) {
    if (t < bi.pauseUntil) { /* 笔画间停顿 */ }
    else if (stepMode) {
      a.progress += dt / 1000;
      if (a.progress >= 1) { a.progress = 0; a.idx++; bi.pauseUntil = t; if (a.idx >= a.data.s.length) { a.idx = a.data.s.length - 1; a.progress = 1; a.done = true; } }
    } else {
      a.progress += dt / strokeDuration(a.idx);
      if (a.progress >= 1) {
        a.progress = 0; a.idx++;
        bi.pauseUntil = t + 240;
        if (a.idx >= a.data.s.length) { a.idx = a.data.s.length - 1; a.progress = 1; a.done = true; }
      }
    }
    drawAnimFrame();
    if (a.done) $('#btnPlay').textContent = '▶ 重播';
  }
  bi.raf = requestAnimationFrame(animTick);
}
function stopAnim() { cancelAnimationFrame(bi.raf); bi.anim = null; bi.raf = 0; }

/* ---- 保存 / 批量导出 ---- */
async function saveCurrent() {
  const { type, dpi } = imgOpts();
  const scale = dpi / 96;
  const name = (bi.chars.join('') || '汉字') + '-笔顺';
  if (radioVal('queryType') === 'sheet' && bi.layout) {
    const o = biOpts();
    const { canvas, ctx } = makeExportCanvas(bi.layout.width, bi.layout.height, scale, type !== 'png');
    Core.renderSheet(ctx, bi.layout, o);
    await saveCanvas(canvas, name, type);
  } else if (bi.anim) {
    const { W, H } = animSize();
    const { canvas, ctx } = makeExportCanvas(W, H, scale, type !== 'png');
    const a = bi.anim, o = biOpts();
    Core.renderAnimFrame(ctx, W, H, a.data, {
      fg: o.fg, trace: o.trace, gridType: o.gridType, gridStyle: o.gridStyle, gridColor: o.gridColor,
      mode: o.mode === 'trace' ? 'trace' : (o.mode === 'follow' ? 'follow' : 'cumulative'),
      outline: o.outline, upto: a.idx + 1, anim: { index: a.idx, progress: a.progress },
    });
    await saveCanvas(canvas, name, type);
  } else toast('请先查询笔顺');
}
async function batchExport() {
  let chars = queryChars();
  let all = false;
  if (!chars.length) {
    if (!confirm('输入框为空：是否导出全部 9531 个汉字的笔顺图？\n（数量很大，可能需要几分钟）')) return;
    chars = Object.keys(window.HANZI_INDEX); all = true;
  }
  const { type, dpi } = imgOpts();
  if (type === 'bmp' && dpi >= 300 && chars.length > 200) { toast('bmp 体积很大，建议改用 png/jpg', 3500); }
  const scale = dpi / 96;
  const o = biOpts();
  showProgress('正在加载字库…');
  const files = [];
  const batchSize = 40;
  let done = 0;
  for (let i = 0; i < chars.length; i += batchSize) {
    const part = chars.slice(i, i + batchSize);
    const { data } = await ensureChars(part);
    for (const ch of part) {
      if (!data[ch]) continue;
      const layout = Core.layoutSheet([{ ch, data: data[ch] }], o);
      const { canvas, ctx } = makeExportCanvas(layout.width, layout.height, scale, type !== 'png');
      Core.renderSheet(ctx, layout, o);
      const ext = type === 'jpg' ? 'jpg' : type;
      files.push({ name: `${ch}.${ext}`, data: await canvasToU8(canvas, type) });
      done++;
    }
    setProgress(`正在导出 ${done} / ${chars.length} …`, done / chars.length);
    await sleep(0);
  }
  if (!files.length) { hideProgress(); toast('没有可导出的汉字'); return; }
  setProgress('正在打包 ZIP…', 1);
  await sleep(30);
  const zip = zipStore(files);
  download(zip, all ? '全部汉字笔顺.zip' : '汉字笔顺导出.zip');
  hideProgress();
  toast(`已导出 ${files.length} 张图片 🎉`);
}

/* ---- 事件绑定 ---- */
$('#btnQuery').addEventListener('click', () => doQuery());
$('#hanziInput').addEventListener('keydown', e => { if (e.key === 'Enter') doQuery(); });
$('#btnPrev').addEventListener('click', () => { if (bi.chars.length) doQuery(bi.cur - 1 < 0 ? bi.chars.length - 1 : bi.cur - 1); });
$('#btnNext').addEventListener('click', () => { if (bi.chars.length) doQuery((bi.cur + 1) % bi.chars.length); });
$('#btnSave').addEventListener('click', saveCurrent);
$('#btnBatch').addEventListener('click', batchExport);
$('#btnPlay').addEventListener('click', () => {
  const a = bi.anim; if (!a) return;
  if (a.done) { startAnim(); return; }
  a.playing = !a.playing;
  $('#btnPlay').textContent = a.playing ? '⏸ 暂停' : '▶ 播放';
});
$('#btnReplay').addEventListener('click', startAnim);
$$('input[name="queryType"]').forEach(el => el.addEventListener('change', () => doQuery(bi.cur)));
['splitMode'].forEach(name => $$(`input[name="${name}"]`).forEach(el => el.addEventListener('change', () => {
  if (radioVal('queryType') === 'sheet') renderSheetView(); else if (bi.anim) drawAnimFrame();
})));
['fgColor', 'traceColor', 'gapX', 'gapY', 'gridType', 'gridStyle', 'gridColor', 'fontSize', 'perRow', 'showOutline'].forEach(id => {
  $('#' + id).addEventListener('input', () => {
    if (!bi.items.length) return;
    if (radioVal('queryType') === 'sheet') renderSheetView();
    else { sizeAnimCanvas(); }
  });
});
$('#btnFullscreen').addEventListener('click', () => {
  const wrap = $('#stageWrap');
  if (!document.fullscreenElement) wrap.requestFullscreen().catch(() => toast('当前浏览器不支持全屏'));
  else document.exitFullscreen();
});
$('#btnExitFs').addEventListener('click', () => document.exitFullscreen());
document.addEventListener('fullscreenchange', () => {
  const fs = !!document.fullscreenElement;
  $('#btnExitFs').classList.toggle('hidden', !fs);
  if (bi.anim) sizeAnimCanvas();
  else if (bi.layout) renderSheetView();
});
window.addEventListener('resize', () => { if (bi.anim) sizeAnimCanvas(); });
$('#btnAbout').addEventListener('click', () => $('#modal').classList.remove('hidden'));
$('#btnCloseModal').addEventListener('click', () => $('#modal').classList.add('hidden'));
$('#modal').addEventListener('click', e => { if (e.target === $('#modal')) $('#modal').classList.add('hidden'); });

/* ============================================================
 * 标签页 2：拼音字母
 * ============================================================ */
const PINYIN = {
  '声母': ['b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'zh', 'ch', 'sh', 'r', 'z', 'c', 's', 'y', 'w'],
  '韵母': ['a', 'o', 'e', 'i', 'u', 'ü', 'ai', 'ei', 'ui', 'ao', 'ou', 'iu', 'ie', 'üe', 'er', 'an', 'en', 'in', 'un', 'ün', 'ang', 'eng', 'ing', 'ong'],
  '整体认读': ['zhi', 'chi', 'shi', 'ri', 'zi', 'ci', 'si', 'yi', 'wu', 'yu', 'ye', 'yue', 'yuan', 'yin', 'yun', 'ying'],
};
const SPEECH_MAP = { b: 'bo', p: 'po', m: 'mo', f: 'fo', d: 'de', t: 'te', n: 'ne', l: 'le', g: 'ge', k: 'ke', h: 'he', j: 'ji', q: 'qi', x: 'xi', zh: 'zhi', ch: 'chi', sh: 'shi', r: 'ri', z: 'zi', c: 'ci', s: 'si', y: 'yi', w: 'wu', 'ü': 'yu', 'üe': 'yue', 'ün': 'yun' };
const audioKey = p => p.replace(/ü/g, 'v');
let currentAudio = null;
function speakPinyin(p, btn) {
  $$('.py-btn.speaking').forEach(b => b.classList.remove('speaking'));
  btn.classList.add('speaking');
  const finish = () => btn.classList.remove('speaking');
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  const a = new Audio('audio/' + audioKey(p) + '.mp3');
  currentAudio = a;
  a.onended = finish;
  a.onerror = () => {
    if (!('speechSynthesis' in window)) { toast('当前浏览器不支持语音朗读'); finish(); return; }
    const u = new SpeechSynthesisUtterance(SPEECH_MAP[p] || p);
    u.lang = 'zh-CN'; u.rate = 0.75;
    const voices = speechSynthesis.getVoices();
    const zh = voices.find(v => /zh[-_]CN/i.test(v.lang)) || voices.find(v => /^zh/i.test(v.lang));
    if (zh) u.voice = zh;
    u.onend = finish; u.onerror = finish;
    speechSynthesis.speak(u);
  };
  a.play().catch(() => a.onerror());
}
function buildPinyin() {
  const box = $('#pinyinGroups');
  for (const [group, list] of Object.entries(PINYIN)) {
    const sec = document.createElement('div');
    sec.className = 'py-group';
    const h = document.createElement('h3'); h.textContent = group;
    const btns = document.createElement('div'); btns.className = 'py-btns';
    list.forEach(p => {
      const b = document.createElement('button');
      b.className = 'py-btn'; b.textContent = p;
      b.addEventListener('click', () => speakPinyin(p, b));
      btns.appendChild(b);
    });
    sec.append(h, btns); box.appendChild(sec);
  }
}

/* ============================================================
 * 标签页 3/4：字帖（汉字 / 字母数字 共用面板）
 * ============================================================ */
const A4 = { w: 794, h: 1123 }; /* 96dpi */
function buildCopybookPanel(container, kind) {
  const isHanziKind = kind === 'hanzi';
  const uid = kind;
  container.innerHTML = `
  <div class="zt-controls">
    <fieldset class="grp" style="flex:1;min-width:240px">
      <legend>${isHanziKind ? '字帖内容' : '字符范围'}</legend>
      ${isHanziKind
        ? `<textarea class="zt-chars" placeholder="输入要练习的汉字">一二三四五六七八九十</textarea>`
        : `<label class="check"><input type="checkbox" class="zt-upper" checked><span>大写字母 A-Z</span></label>
           <label class="check"><input type="checkbox" class="zt-lower" checked><span>小写字母 a-z</span></label>
           <label class="check"><input type="checkbox" class="zt-digit" checked><span>数字 0-9</span></label>`}
    </fieldset>
    <fieldset class="grp">
      <legend>每字行数</legend>
      <div class="row"><label>每个字</label><input type="number" class="zt-rows" value="2" min="1" max="8"> 行</div>
      <div class="row"><label>描红</label><input type="number" class="zt-trace" value="1" min="0" max="8"> 行</div>
      <label class="check"><input type="checkbox" class="zt-model" checked><span>首字范</span></label>
      <label class="check"><input type="checkbox" class="zt-pagenum" checked><span>显示页码</span></label>
      <div class="row"><label>排版</label><select class="zt-duplex"><option value="0">单面</option><option value="1">双面</option></select></div>
    </fieldset>
    <fieldset class="grp">
      <legend>字体与格子</legend>
      <div class="row"><label>字体</label><select class="zt-font">
        ${isHanziKind ? '<option value="vector" selected>标准楷体(矢量)</option>' : ''}
        <option value="KaiTi, STKaiti, serif" ${isHanziKind ? '' : 'selected'}>楷体</option>
        <option value="SimSun, 宋体, serif">宋体</option>
        <option value="SimHei, 黑体, sans-serif">黑体</option>
        <option value="FangSong, 仿宋, serif">仿宋</option>
        ${isHanziKind ? '' : '<option value="Times New Roman, serif">Times</option><option value="Comic Sans MS, cursive">手写体</option>'}
      </select></div>
      <div class="row"><label>X轴微调</label><input type="range" class="zt-ox" min="-30" max="30" value="0"><span class="zt-oxv mini">0</span></div>
      <div class="row"><label>Y轴微调</label><input type="range" class="zt-oy" min="-30" max="30" value="0"><span class="zt-oyv mini">0</span></div>
      <div class="row"><label>字号</label><select class="zt-cell"><option>48</option><option>60</option><option selected>72</option><option>96</option></select></div>
      <div class="row"><label>边框</label><select class="zt-grid"><option value="tian" selected>田字格</option><option value="mi">米字格</option><option value="none">无</option></select>
      <input type="color" class="zt-gridcolor" value="#808000"></div>
      <div class="row"><label>线型</label><select class="zt-gridstyle"><option value="outer" selected>外实里虚</option><option value="solid">全实线</option><option value="dashed">全虚线</option></select></div>
    </fieldset>
    <fieldset class="grp">
      <legend>导出打印</legend>
      <div class="row radios">
        <label class="radio"><input type="radio" name="ztType-${uid}" value="jpg" checked><span>jpg</span></label>
        <label class="radio"><input type="radio" name="ztType-${uid}" value="png"><span>png</span></label>
        <label class="radio"><input type="radio" name="ztType-${uid}" value="bmp"><span>bmp</span></label>
      </div>
      <div class="row radios"><span class="mini">dpi</span>
        <label class="radio"><input type="radio" name="ztDpi-${uid}" value="96"><span>96</span></label>
        <label class="radio"><input type="radio" name="ztDpi-${uid}" value="300" checked><span>300</span></label>
        <label class="radio"><input type="radio" name="ztDpi-${uid}" value="600"><span>600</span></label>
      </div>
      <div class="row btns"><button class="btn zt-save">保存当前页</button></div>
      <div class="row btns"><button class="btn zt-saveall">导出全部页</button><button class="btn zt-print">打印</button></div>
    </fieldset>
  </div>
  <div class="zt-main">
    <div class="zt-preview">
      <canvas class="zt-canvas"></canvas>
      <div class="zt-pagenav">
        <button class="btn zt-prev">‹ 上一页</button>
        <span class="zt-pageinfo">第 1 / 1 页</span>
        <button class="btn zt-next">下一页 ›</button>
      </div>
    </div>
    <div class="zt-side">
      <p class="mini">版面：A4 整版（210×297mm）。<br>「首字范」突出显示每字第一格；「描红」行用浅灰色字供描写，其余为空行练习。<br>双面排版时偶数页页码在左下角。<br>打印建议：jpg/png + 300dpi。</p>
    </div>
  </div>`;

  const st = { pages: [], pageIndex: 0, layout: null, chars: [] };
  const canvas = $('.zt-canvas', container), ctx = canvas.getContext('2d');
  const val = sel => $(sel, container).value;
  const checked = sel => $(sel, container).checked;

  function charset() {
    if (isHanziKind) return [...val('.zt-chars')].filter(isHanzi);
    let s = '';
    if (checked('.zt-upper')) s += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (checked('.zt-lower')) s += 'abcdefghijklmnopqrstuvwxyz';
    if (checked('.zt-digit')) s += '0123456789';
    return [...s];
  }
  function baseOpts() {
    const cell = +val('.zt-cell') * 1.25;
    return {
      cellSize: cell, gap: 8, margin: 42, footerH: 26,
      rowsPerChar: Math.max(1, +val('.zt-rows')),
      traceRows: Math.max(0, +val('.zt-trace')),
      showModel: checked('.zt-model'),
      pageNumber: checked('.zt-pagenum'),
      duplex: val('.zt-duplex') === '1',
      gridType: val('.zt-grid'), gridStyle: val('.zt-gridstyle'), gridColor: val('.zt-gridcolor'),
      fg: '#1a1a1a', trace: '#c9c9c9',
      fontMode: val('.zt-font') === 'vector' ? 'vector' : 'font',
      font: val('.zt-font') === 'vector' ? 'KaiTi, STKaiti, serif' : val('.zt-font'),
      offsetX: +val('.zt-ox'), offsetY: +val('.zt-oy'),
    };
  }
  async function generate(resetPage) {
    const chars = charset();
    if (!chars.length) { toast('请先输入/选择字符'); return; }
    let dataMap = {};
    if (isHanziKind && baseOpts().fontMode === 'vector') {
      const { data, missing } = await ensureChars(chars);
      dataMap = data;
      if (missing.length) toast('以下字将用系统字体显示：' + missing.join(''), 3000);
    }
    const o = baseOpts();
    o.chars = chars.map(ch => ({ ch, data: dataMap[ch] || null }));
    o.pageW = A4.w; o.pageH = A4.h;
    st.layout = Core.layoutCopybook(o);
    st.pages = st.layout.pages;
    st.chars = chars;
    if (resetPage) st.pageIndex = 0;
    st.pageIndex = Math.min(st.pageIndex, st.pages.length - 1);
    drawPreview();
  }
  function drawPreview() {
    if (!st.pages.length) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = A4.w * dpr; canvas.height = A4.h * dpr;
    canvas.style.width = '100%';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const o = baseOpts(); o.pageW = A4.w; o.pageH = A4.h;
    Core.renderCopybookPage(ctx, st.pages[st.pageIndex], st.pageIndex, o);
    $('.zt-pageinfo', container).textContent = `第 ${st.pageIndex + 1} / ${st.pages.length} 页`;
  }
  function exportOpts() {
    const type = document.querySelector(`input[name="ztType-${uid}"]:checked`).value;
    const dpi = +document.querySelector(`input[name="ztDpi-${uid}"]:checked`).value;
    return { type, dpi, k: dpi / 96 };
  }
  function renderExportPage(idx, k) {
    const o = baseOpts();
    ['cellSize', 'gap', 'margin', 'footerH'].forEach(key => o[key] *= k);
    o.pageW = A4.w * k; o.pageH = A4.h * k;
    const c = document.createElement('canvas');
    c.width = Math.round(o.pageW); c.height = Math.round(o.pageH);
    const cx = c.getContext('2d');
    Core.renderCopybookPage(cx, st.pages[idx], idx, o);
    return c;
  }
  $('.zt-save', container).addEventListener('click', async () => {
    if (!st.pages.length) return;
    const { type, k } = exportOpts();
    await saveCanvas(renderExportPage(st.pageIndex, k), `字帖-第${st.pageIndex + 1}页`, type);
  });
  $('.zt-saveall', container).addEventListener('click', async () => {
    if (!st.pages.length) return;
    const { type, k } = exportOpts();
    showProgress('正在导出字帖…');
    const files = [];
    for (let i = 0; i < st.pages.length; i++) {
      files.push({ name: `字帖-第${i + 1}页.${type === 'jpg' ? 'jpg' : type}`, data: await canvasToU8(renderExportPage(i, k), type) });
      setProgress(`正在导出 ${i + 1} / ${st.pages.length} 页…`, (i + 1) / st.pages.length);
      await sleep(0);
    }
    download(zipStore(files), '字帖-A4.zip');
    hideProgress();
    toast(`已导出 ${files.length} 页 🎉`);
  });
  $('.zt-print', container).addEventListener('click', async () => {
    if (!st.pages.length) return;
    const k = Math.min(exportOpts().k, 300 / 96);
    const urls = [];
    for (let i = 0; i < st.pages.length; i++) urls.push(renderExportPage(i, k).toDataURL('image/jpeg', 0.92));
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      @page { size: A4; margin: 0; }
      html,body{margin:0;padding:0;}
      img{width:210mm;height:297mm;display:block;page-break-after:always;}
    </style></head><body>${urls.map(u => `<img src="${u}">`).join('')}</body></html>`);
    doc.close();
    setTimeout(() => { iframe.contentWindow.focus(); iframe.contentWindow.print(); setTimeout(() => iframe.remove(), 60000); }, 400);
  });
  $('.zt-prev', container).addEventListener('click', () => { if (st.pageIndex > 0) { st.pageIndex--; drawPreview(); } });
  $('.zt-next', container).addEventListener('click', () => { if (st.pageIndex < st.pages.length - 1) { st.pageIndex++; drawPreview(); } });
  let deb = 0;
  container.addEventListener('input', e => {
    if (e.target.classList.contains('zt-ox')) $('.zt-oxv', container).textContent = e.target.value;
    if (e.target.classList.contains('zt-oy')) $('.zt-oyv', container).textContent = e.target.value;
    clearTimeout(deb);
    deb = setTimeout(() => generate(false), 250);
  });
  container.addEventListener('change', () => { clearTimeout(deb); generate(false); });
  generate(true);
}

/* ============================================================
 * 标签切换 & 初始化
 * ============================================================ */
$$('.tab').forEach(btn => btn.addEventListener('click', () => {
  $$('.tab').forEach(b => b.classList.toggle('active', b === btn));
  $$('.tabpanel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + btn.dataset.tab));
}));

buildPinyin();
buildCopybookPanel($('#zitiePanel'), 'hanzi');
buildCopybookPanel($('#engnumPanel'), 'latin');

/* URL 参数：#tab=pinyin&q=你好&mode=anim&split=trace&grid=mi （便于分享/测试） */
(function applyHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('q')) $('#hanziInput').value = h.get('q');
  if (h.get('mode')) { const el = document.querySelector(`input[name="queryType"][value="${h.get('mode')}"]`); if (el) el.checked = true; }
  if (h.get('split')) { const el = document.querySelector(`input[name="splitMode"][value="${h.get('split')}"]`); if (el) el.checked = true; }
  if (h.get('grid')) $('#gridType').value = h.get('grid');
  const tab = h.get('tab');
  if (tab) { const btn = document.querySelector(`.tab[data-tab="${tab}"]`); if (btn) btn.click(); }
})();
doQuery();
