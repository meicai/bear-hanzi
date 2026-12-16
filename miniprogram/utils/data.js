/* ============================================================
 * 字形数据按需加载
 * 优先级：离线 subset → 内存缓存 → 本地文件缓存 → 网络（baseURL）
 * 网络格式 {strokes, medians} → 内部格式 {s, m}
 * 持久缓存：wx.env.USER_DATA_PATH/hzcache/<encodeURIComponent(ch)>.json
 * 并发请求按字去重；失败归入 missing。
 * ============================================================ */
'use strict';
var subset = require('./data-subset.js');
var config = require('./config.js');

var mem = Object.create(null);      /* 内存缓存 */
var inflight = Object.create(null); /* 并发去重 */
var fs = wx.getFileSystemManager();
var CACHE_DIR = wx.env.USER_DATA_PATH + '/hzcache';
var dirReady = false;

function valid(d) {
  return !!(d && Array.isArray(d.s) && Array.isArray(d.m) && d.s.length > 0);
}

function ensureDir() {
  if (dirReady) return;
  try {
    fs.mkdirSync(CACHE_DIR, true);
    dirReady = true;
  } catch (e) {
    try { fs.accessSync(CACHE_DIR); dirReady = true; } catch (e2) { /* 忽略 */ }
  }
}

function cachePath(ch) {
  return CACHE_DIR + '/' + encodeURIComponent(ch) + '.json';
}

function readCache(ch) {
  return new Promise(function (resolve) {
    try {
      fs.readFile({
        filePath: cachePath(ch),
        encoding: 'utf8',
        success: function (res) {
          try {
            var d = JSON.parse(res.data);
            resolve(valid(d) ? d : null);
          } catch (e) { resolve(null); }
        },
        fail: function () { resolve(null); }
      });
    } catch (e) { resolve(null); }
  });
}

function writeCache(ch, d) {
  try {
    ensureDir();
    fs.writeFile({
      filePath: cachePath(ch),
      data: JSON.stringify({ s: d.s, m: d.m }),
      encoding: 'utf8',
      fail: function () { /* 缓存失败不影响使用 */ }
    });
  } catch (e) { /* 忽略 */ }
}

function fetchNet(ch) {
  return new Promise(function (resolve, reject) {
    wx.request({
      url: config.baseURL + '/data/chars/' + encodeURIComponent(ch) + '.json',
      dataType: 'json',
      success: function (res) {
        var body = res.data;
        if (res.statusCode === 200 && body &&
            Array.isArray(body.strokes) && Array.isArray(body.medians)) {
          resolve({ s: body.strokes, m: body.medians });
        } else {
          reject(new Error('字形数据响应异常：' + ch));
        }
      },
      fail: function (err) { reject(err); }
    });
  });
}

function loadOne(ch) {
  if (valid(subset[ch])) return Promise.resolve(subset[ch]);
  if (mem[ch]) return Promise.resolve(mem[ch]);
  if (inflight[ch]) return inflight[ch];
  var p = readCache(ch).then(function (d) {
    if (d) { mem[ch] = d; return d; }
    return fetchNet(ch).then(function (nd) {
      mem[ch] = nd;
      writeCache(ch, nd);
      return nd;
    });
  });
  inflight[ch] = p;
  var clear = function () { delete inflight[ch]; };
  p.then(clear, clear);
  return p;
}

/* ensureChars(chars) → Promise<{data:{字:{s,m}}, missing:[字]}> */
function ensureChars(chars) {
  var list = [];
  (chars || []).forEach(function (c) {
    if (list.indexOf(c) < 0) list.push(c);
  });
  return Promise.all(list.map(function (ch) {
    return loadOne(ch).then(
      function (d) { return { ch: ch, d: d }; },
      function () { return { ch: ch, d: null }; }
    );
  })).then(function (results) {
    var data = {}, missing = [];
    results.forEach(function (r) {
      if (r.d) data[r.ch] = r.d;
      else missing.push(r.ch);
    });
    return { data: data, missing: missing };
  });
}

module.exports = { ensureChars: ensureChars };