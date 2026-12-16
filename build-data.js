// Build compact stroke-order data bundles from hanzi-writer-data (makemeahanzi).
// Prereq: extract src-data/hwd.tgz first:
//   tar -xzf src-data/hwd.tgz -C src-data/hwd
// Output:
//   web/data/hanzi-data.js   -> window.HANZI_DATA = { char: {s:[paths], m:[medians]} }  (web, works on file://)
//   web/data/chars/*.json    -> per-char {strokes, medians} (mini-program / server mode)
const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, 'src-data', 'hwd', 'package');
const OUT = path.join(__dirname, 'web', 'data');
fs.mkdirSync(path.join(OUT, 'chars'), { recursive: true });

const files = fs.readdirSync(SRC).filter(f => f.endsWith('.json') && f !== 'package.json');
const data = {};
let n = 0;
for (const f of files) {
  const ch = f.replace(/\.json$/, '');
  if ([...ch].length !== 1) continue;
  const j = JSON.parse(fs.readFileSync(path.join(SRC, f), 'utf8'));
  if (!j.strokes || !j.medians) continue;
  data[ch] = { s: j.strokes, m: j.medians };
  fs.writeFileSync(path.join(OUT, 'chars', f), JSON.stringify({ strokes: j.strokes, medians: j.medians }));
  n++;
}
const json = JSON.stringify(data);
fs.writeFileSync(path.join(OUT, 'hanzi-data.js'), 'window.HANZI_DATA=' + json + ';');
console.log('chars:', n);
console.log('bundle JSON bytes:', json.length, '=', (json.length / 1048576).toFixed(1), 'MB');