// Node smoke test: core.js rendering pipeline with a mock 2D context.
const Core = require('./web/core.js');
const subset = require('./miniprogram/utils/data-subset.js');
const calls = { fill: 0, stroke: 0, clip: 0, fillText: 0 };
const ctx = new Proxy({}, {
  get(t, k) {
    if (k === 'canvas') return {};
    if (typeof k === 'string' && ['fill', 'stroke', 'clip', 'fillText', 'beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'closePath', 'save', 'restore', 'translate', 'scale', 'setTransform', 'clearRect', 'fillRect', 'strokeRect', 'setLineDash'].includes(k))
      return (...a) => { if (calls[k] != null) calls[k]++; };
    return t[k];
  },
  set(t, k, v) { t[k] = v; return true; }
});
const data = subset['国'];
if (!data) throw new Error('subset missing 国');
// sheet
const o = { mode: 'trace', fg: '#000', trace: '#ccc', gridType: 'tian', gridStyle: 'outer', gridColor: '#808000', cellSize: 96, perRow: 8, gapX: 10, gapY: 10, pad: 16, outline: true };
const layout = Core.layoutSheet([{ ch: '国', data }], o);
if (layout.cells.length !== 8) throw new Error('国 should have 8 stroke cells, got ' + layout.cells.length);
Core.renderSheet(ctx, layout, o);
// anim frame mid-stroke
Core.renderAnimFrame(ctx, 600, 600, data, { ...o, mode: 'cumulative', upto: 3, anim: { index: 2, progress: 0.5 }, background: '#fff' });
if (!calls.clip) throw new Error('partial stroke should clip');
// copybook
const co = { chars: [{ ch: '国', data }, { ch: 'A', data: null }], rowsPerChar: 2, traceRows: 1, showModel: true, pageW: 794, pageH: 1123, margin: 42, cellSize: 90, gap: 8, footerH: 26, pageNumber: true, duplex: true, gridType: 'tian', gridStyle: 'outer', gridColor: '#808000', fg: '#111', trace: '#ccc', fontMode: 'vector', font: 'KaiTi', offsetX: 0, offsetY: 0 };
const book = Core.layoutCopybook(co);
if (!book.pages.length) throw new Error('no pages');
Core.renderCopybookPage(ctx, book.pages[0], 0, co);
if (!calls.fillText) throw new Error('latin char should use fillText');
console.log('SMOKE OK', JSON.stringify(calls), 'pages:', book.pages.length, 'cols:', book.cols);