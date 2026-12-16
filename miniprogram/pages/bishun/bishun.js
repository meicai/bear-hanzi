/* ============================================================
 * 页面 1：学汉字笔顺
 * 笔顺查询（拆分表）/ 动画演示 / 逐笔显示；专注模式；保存图片。
 * ============================================================ */
'use strict';
var Core = require('../../utils/core.js');
var dataMod = require('../../utils/data.js');
var saveImage = require('../../utils/save-image.js');

var SPLIT_VALUES = ['follow', 'cumulative', 'trace'];
var GRID_VALUES = ['tian', 'mi', 'none'];
var STYLE_VALUES = ['outer', 'solid', 'dashed'];
var QUERY_VALUES = ['sheet', 'anim', 'step'];
var FG_COLORS = ['#000000', '#b5382a', '#1f5aa8', '#2e7d32'];
var TRACE_COLORS = ['#c0c0c0', '#e8b4b0', '#b8cfe8'];
var GRID_COLORS = ['#808000', '#b5382a', '#1f5aa8'];
var FONT_SIZE = 72; /* cellSize = round(72 * 1.34) = 96 */
var SHEET_CELL = 64; /* 手机屏宽有限：拆分表格子用 64css px，配合自适应每行个数 */

function isHanzi(ch) {
  return /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(ch);
}
function toast(title) { wx.showToast({ title: title, icon: 'none' }); }

Page({
  data: {
    input: '少年强则国强',
    charPos: '',
    splitOptions: ['跟随式', '笔画式', '描红'], splitIndex: 1,
    gridOptions: ['田字格', '米字格', '无'], gridIndex: 0,
    styleOptions: ['外实里虚', '全实线', '全虚线'], styleIndex: 0,
    queryOptions: ['笔顺查询', '动画演示', '逐笔显示'], queryIndex: 0,
    queryType: 'sheet',
    fgColors: FG_COLORS, fgIndex: 0,
    traceColors: TRACE_COLORS, traceIndex: 0,
    gridColors: GRID_COLORS, gridColorIndex: 0,
    canvasW: 300, canvasH: 300, stageH: 320,
    focus: false,
    hasContent: false,
    strokeInfo: '',
    playLabel: '暂停'
  },

  onLoad: function () {
    var sys = wx.getSystemInfoSync();
    this.dpr = sys.pixelRatio || 2;
    this.winW = sys.windowWidth;
    this.winH = sys.windowHeight;
    this.chars = [];
    this.cur = 0;
    this.items = [];
    this.layout = null;
    this.anim = null;
    this.rafId = 0;
    this.lastT = 0;
    this.pauseUntil = 0;
    this.canvas = null;
    this.ctx = null;
  },

  onReady: function () {
    var self = this;
    this.initCanvas(function () { self.doQuery(); });
  },

  onHide: function () {
    if (this.anim && this.anim.playing) this.pauseAnim();
  },

  onUnload: function () { this.stopAnim(); },

  initCanvas: function (cb, tries) {
    var self = this;
    tries = tries || 0;
    wx.createSelectorQuery().in(this).select('#stage').fields({ node: true, size: true }).exec(function (res) {
      if (!res || !res[0] || !res[0].node) {
        if (tries < 30) setTimeout(function () { self.initCanvas(cb, tries + 1); }, 100);
        return;
      }
      self.canvas = res[0].node;
      self.ctx = self.canvas.getContext('2d');
      if (cb) cb();
    });
  },

  opts: function () {
    var d = this.data;
    return {
      mode: SPLIT_VALUES[d.splitIndex],
      fg: FG_COLORS[d.fgIndex],
      trace: TRACE_COLORS[d.traceIndex],
      gridType: GRID_VALUES[d.gridIndex],
      gridStyle: STYLE_VALUES[d.styleIndex],
      gridColor: GRID_COLORS[d.gridColorIndex],
      cellSize: SHEET_CELL,
      perRow: this.sheetPerRow(), gapX: 10, gapY: 10, pad: 16,
      outline: false
    };
  },

  /* 每行个数按屏宽自适应：整表宽度不超屏幕，避免横向裁切 */
  sheetPerRow: function () {
    var chrome = this.data.focus ? 0 : 72; /* page+card+stage 内边距合计(css px) */
    var avail = this.winW - chrome;
    var cell = SHEET_CELL, gap = 10, pad = 16;
    var n = Math.floor((avail - pad * 2 + gap) / (cell + gap));
    return Math.max(1, Math.min(8, n));
  },

  /* 按当前 data.canvasW/H 设置画布物理像素并重设变换 */
  applySize: function (draw) {
    var c = this.canvas;
    if (!c) return;
    /* 限制物理边长 ≤4096，避免超长笔顺表超出 canvas 纹理上限而白屏 */
    var dpr = Math.min(this.dpr, 4096 / this.data.canvasW, 4096 / this.data.canvasH);
    dpr = Math.max(0.5, dpr);
    this.usedDpr = dpr;
    c.width = Math.round(this.data.canvasW * dpr);
    c.height = Math.round(this.data.canvasH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (draw) draw();
  },

  /* ---------- 查询 ---------- */
  doQuery: function (singleChar) {
    var self = this;
    var all = Array.from(this.data.input).filter(isHanzi);
    if (!all.length) { toast('请输入至少一个汉字'); return; }
    this.chars = all;
    if (singleChar == null) this.cur = 0;
    else this.cur = Math.max(0, Math.min(all.length - 1, singleChar));
    var qt = QUERY_VALUES[this.data.queryIndex];
    var showChars = (qt === 'sheet' && singleChar == null) ? all : [all[this.cur]];
    wx.showLoading({ title: '加载字形…', mask: true });
    dataMod.ensureChars(showChars).then(function (res) {
      wx.hideLoading();
      if (res.missing.length) toast('字库暂未收录：' + res.missing.join('、'));
      self.items = showChars.filter(function (c) { return res.data[c]; }).map(function (c) {
        return { ch: c, data: res.data[c] };
      });
      self.setData({
        charPos: all.length > 1 ? ('第 ' + (self.cur + 1) + ' / ' + all.length + ' 字：' + all[self.cur]) : '',
        hasContent: self.items.length > 0
      });
      self.stopAnim();
      if (!self.items.length) { self.clearCanvas(); return; }
      if (qt === 'sheet') self.renderSheetView();
      else self.startAnim();
    }).catch(function (err) {
      console.error('doQuery fail', err);
      wx.hideLoading();
      toast('字库加载失败');
    });
  },

  clearCanvas: function () {
    if (!this.ctx) return;
    this.ctx.clearRect(0, 0, this.data.canvasW, this.data.canvasH);
    this.setData({ strokeInfo: '' });
  },

  /* ---------- 笔顺拆分表 ---------- */
  renderSheetView: function () {
    var self = this;
    var o = this.opts();
    this.layout = Core.layoutSheet(this.items, o);
    var stageH = this.data.focus
      ? (this.winH - 120)
      : Math.min(this.layout.height + 8, Math.round(this.winH * 0.55));
    this.setData({
      canvasW: this.layout.width,
      canvasH: this.layout.height,
      stageH: stageH
    }, function () {
      self.applySize(function () {
        self.ctx.clearRect(0, 0, self.layout.width, self.layout.height);
        var ro = {};
        for (var k in o) ro[k] = o[k];
        ro.background = '#fffdf7';
        Core.renderSheet(self.ctx, self.layout, ro);
      });
    });
  },

  /* ---------- 动画演示 / 逐笔显示 ---------- */
  animSize: function () {
    var W, H;
    if (this.data.focus) { W = this.winW; H = this.winH - 96; }
    else { W = this.winW - 32; H = Math.min(W, Math.round(this.winH * 0.5)); }
    return { W: Math.max(260, W), H: Math.max(260, H) };
  },

  startAnim: function () {
    if (!this.items.length) return;
    var item = this.items[0];
    this.anim = { data: item.data, ch: item.ch, idx: 0, progress: 0, playing: true, done: false };
    this.lastT = 0;
    this.pauseUntil = 0;
    var self = this;
    var size = this.animSize();
    this.setData({
      canvasW: size.W, canvasH: size.H, stageH: size.H,
      playLabel: '暂停', strokeInfo: ''
    }, function () {
      self.applySize(function () { self.drawAnimFrame(); });
      self.startLoop();
    });
  },

  strokeDuration: function (idx) {
    var med = (this.anim && this.anim.data.m[idx]) || [];
    var len = 0;
    for (var i = 1; i < med.length; i++) {
      var dx = med[i][0] - med[i - 1][0], dy = med[i][1] - med[i - 1][1];
      len += Math.sqrt(dx * dx + dy * dy);
    }
    return Math.max(360, Math.min(1300, 300 + len * 0.85));
  },

  drawAnimFrame: function () {
    var a = this.anim;
    if (!a || !this.ctx) return;
    var size = this.animSize();
    var o = this.opts();
    var stepMode = QUERY_VALUES[this.data.queryIndex] === 'step';
    Core.renderAnimFrame(this.ctx, size.W, size.H, a.data, {
      fg: o.fg, trace: o.trace,
      gridType: o.gridType, gridStyle: o.gridStyle, gridColor: o.gridColor,
      mode: o.mode === 'trace' ? 'trace' : (o.mode === 'follow' ? 'follow' : 'cumulative'),
      outline: o.outline,
      upto: stepMode ? a.idx + (a.progress >= 1 ? 1 : 0) : a.idx + 1,
      anim: stepMode ? null : { index: a.idx, progress: a.progress },
      background: '#ffffff'
    });
    var n = a.data.s.length;
    var info = '「' + a.ch + '」 第 ' + Math.min(a.idx + 1, n) + ' / ' + n + ' 笔' + (a.done ? ' · 书写完成 ✓' : '');
    if (info !== this.data.strokeInfo) this.setData({ strokeInfo: info });
  },

  startLoop: function () {
    var self = this;
    this.stopLoop();
    var tick = function (t) {
      var a = self.anim;
      if (!a || !a.playing || a.done) return;
      if (!self.lastT) self.lastT = t;
      var dt = Math.min(100, t - self.lastT);
      self.lastT = t;
      var stepMode = QUERY_VALUES[self.data.queryIndex] === 'step';
      if (t >= self.pauseUntil) {
        if (stepMode) {
          a.progress += dt / 1000; /* 每秒整笔出现 */
          if (a.progress >= 1) {
            a.progress = 0; a.idx++;
            self.pauseUntil = t;
            if (a.idx >= a.data.s.length) {
              a.idx = a.data.s.length - 1; a.progress = 1; a.done = true;
            }
          }
        } else {
          a.progress += dt / self.strokeDuration(a.idx);
          if (a.progress >= 1) {
            a.progress = 0; a.idx++;
            self.pauseUntil = t + 240; /* 笔间停顿 */
            if (a.idx >= a.data.s.length) {
              a.idx = a.data.s.length - 1; a.progress = 1; a.done = true;
            }
          }
        }
      }
      self.drawAnimFrame();
      if (a.done) { self.setData({ playLabel: '重播' }); return; }
      self.rafId = self.canvas.requestAnimationFrame(tick);
    };
    this.rafId = this.canvas.requestAnimationFrame(tick);
  },

  stopLoop: function () {
    if (this.rafId && this.canvas) this.canvas.cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  },

  stopAnim: function () {
    this.stopLoop();
    this.anim = null;
  },

  pauseAnim: function () {
    if (!this.anim) return;
    this.anim.playing = false;
    this.stopLoop();
    this.setData({ playLabel: '播放' });
  },

  onPlayTap: function () {
    var a = this.anim;
    if (!a) return;
    if (a.done) { this.startAnim(); return; }
    if (a.playing) { this.pauseAnim(); return; }
    a.playing = true;
    this.lastT = 0;
    this.setData({ playLabel: '暂停' });
    this.startLoop();
  },

  onReplay: function () { this.startAnim(); },

  /* ---------- 控件事件 ---------- */
  onInput: function (e) { this.setData({ input: e.detail.value }); },
  onQuery: function () { this.doQuery(); },
  onPrev: function () {
    if (this.chars.length) this.doQuery(this.cur - 1 < 0 ? this.chars.length - 1 : this.cur - 1);
  },
  onNext: function () {
    if (this.chars.length) this.doQuery((this.cur + 1) % this.chars.length);
  },

  refresh: function () {
    if (!this.items.length) return;
    if (QUERY_VALUES[this.data.queryIndex] === 'sheet') this.renderSheetView();
    else this.drawAnimFrame();
  },

  onSplitChange: function (e) { this.setData({ splitIndex: +e.detail.value }); this.refresh(); },
  onGridChange: function (e) { this.setData({ gridIndex: +e.detail.value }); this.refresh(); },
  onStyleChange: function (e) { this.setData({ styleIndex: +e.detail.value }); this.refresh(); },
  onFgTap: function (e) { this.setData({ fgIndex: +e.currentTarget.dataset.idx }); this.refresh(); },
  onTraceTap: function (e) { this.setData({ traceIndex: +e.currentTarget.dataset.idx }); this.refresh(); },
  onGridColorTap: function (e) { this.setData({ gridColorIndex: +e.currentTarget.dataset.idx }); this.refresh(); },

  onQueryChange: function (e) {
    var idx = +e.detail.value;
    this.setData({ queryIndex: idx, queryType: QUERY_VALUES[idx] });
    if (this.chars.length) this.doQuery(this.cur);
  },

  /* ---------- 专注模式 / 保存 ---------- */
  toggleFocus: function () {
    var self = this;
    var focus = !this.data.focus;
    this.setData({ focus: focus });
    if (!this.items.length) return;
    if (QUERY_VALUES[this.data.queryIndex] === 'sheet') {
      this.renderSheetView();
    } else {
      var size = this.animSize();
      this.setData({ canvasW: size.W, canvasH: size.H, stageH: size.H }, function () {
        self.applySize(function () { self.drawAnimFrame(); });
      });
    }
  },

  onSave: function () {
    if (!this.canvas || !this.data.hasContent) { toast('请先查询笔顺'); return; }
    saveImage.saveCanvasImage(this.canvas, this);
  }
});
