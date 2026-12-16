// Split hanzi-data.js into lazy-loadable chunks (script-injection friendly, works on file://).
// Outputs: web/data/index.js (window.HANZI_INDEX = {char: chunkId}), web/data/chunk-NN.js
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'web', 'data');
const raw = fs.readFileSync(path.join(OUT, 'hanzi-data.js'), 'utf8');
const data = JSON.parse(raw.slice('window.HANZI_DATA='.length, -1));
const chars = Object.keys(data).sort();
const N = 32;
const per = Math.ceil(chars.length / N);
const index = {};
for (let i = 0; i < N; i++) {
  const part = {};
  for (const ch of chars.slice(i * per, (i + 1) * per)) { part[ch] = data[ch]; index[ch] = i; }
  fs.writeFileSync(path.join(OUT, `chunk-${String(i).padStart(2, '0')}.js`),
    `window.__hzChunk(${i},${JSON.stringify(part)});`);
}
fs.writeFileSync(path.join(OUT, 'index.js'), 'window.HANZI_INDEX=' + JSON.stringify(index) + ';');
fs.unlinkSync(path.join(OUT, 'hanzi-data.js'));
const sizes = fs.readdirSync(OUT).filter(f => f.startsWith('chunk-')).map(f => fs.statSync(path.join(OUT, f)).size);
console.log('chunks:', N, 'chars:', chars.length, 'max chunk KB:', Math.round(Math.max(...sizes) / 1024), 'index KB:', Math.round(fs.statSync(path.join(OUT, 'index.js')).size / 1024));