/* ============================================================
 * 字帖页面工厂：zitie（汉字，矢量字形）与 engnum（字母数字，系统字体）共用
 * A4 逻辑尺寸 794×1123（96dpi）；预览 canvas CSS 宽 = 屏宽-32，
 * canvas.width = cssW * dpr，渲染时按 canvas.width/794 缩放。
 * ============================================================ */
'use strict';
var Core = require('./core.js');
var dataMod = require('./data.js');
var saveImage = require('./save-image.js');

var A4 = { w: 794, h: 1123 };
var GRID_VALUES = ['tian', 'mi', 'none'];
var SIZE_VALUES = [48, 60, 72, 96];

function isHanzi(ch) {
  return /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(ch);
}

module.exports = function createCopybookPage(kind) {
  var isHanziKind = kind === 'hanzi';
  return {
    data: {
      isHanzi: isHanziKind,
      text: '一二三四五六七八九十',
      upper: true, lower: true, digit: true,
      rowsPerChar: 2, traceRows: 1,
      showModel: true, pageNumber: true,
      duplexOptions: ['单面', '双面'], duplexIndex: 0,
      gridOptions: ['田字格', '米字格', '无'], gridIndex: 0,
      sizeOptions: ['48', '60', '72', '96'], sizeIndex: 2,
      cssW: 300, cssH: 424,
      pageIndex: 0, pageCount: 1,
      missingNote: '',
      generating: false
    },

    onLoad: function () {
      var sys = wx.getSystemInfoSync();
      this.dpr = sys.pixelRatio || 2;
      var cssW = sys.windowWidth - 32;
      this.setData({ cssW: cssW, cssH: Math.round(cssW * A4.h / A4.w) });
      this.pages = [];
      this.layout = null;
      this.pageIndex = 0;
      this.canvas = null;
      this.ctx = null;
    },

    onReady: function () {
      var self = this;
      this.initCanvas(function () { self.generate(true); });
    },

    onUnload: function () {
      this.pages = [];
      this.canvas = null;
      this.ctx = null;
    },

    initCanvas: function (cb, tries) {
      var self = this;
      tries = tries || 0;
      wx.createSelectorQuery().in(this).select('#page').fields({ node: true, size: true }).exec(function (res) {
        if (!res || !res[0] || !res[0].node) {
          if (tries < 30) setTimeout(function () { self.initCanvas(cb, tries + 1); }, 100);
          return;
        }
        self.canvas = res[0].node;
        self.ctx = self.canvas.getContext('2d');
        if (cb) cb();
      });
    },

    charset: function () {
      var out = [];
      if (isHanziKind) {
        Array.from(this.data.text).forEach(function (ch) {
          if (isHanzi(ch) && out.indexOf(ch) < 0) out.push(ch);
        });
        return out;
      }
      var s = '';
      if (this.data.upper) s += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      if (this.data.lower) s += 'abcdefghijklmnopqrstuvwxyz';
      if (this.data.digit) s += '0123456789';
      return Array.from(s);
    },

    baseOpts: function () {
      var d = this.data;
      return {
        cellSize: SIZE_VALUES[d.sizeIndex] * 1.25,
        gap: 8, margin: 42, footerH: 26,
        rowsPerChar: d.rowsPerChar,
        traceRows: d.traceRows,
        showModel: d.showModel,
        pageNumber: d.pageNumber,
        duplex: d.duplexIndex === 1,
        gridType: GRID_VALUES[d.gridIndex],
        gridStyle: 'outer',
        gridColor: '#808000',
        fg: '#1a1a1a',
        trace: '#c0c0c0',
        fontMode: isHanziKind ? 'vector' : 'font',
        font: 'KaiTi, STKaiti, serif',
        offsetX: 0, offsetY: 0,
        pageW: A4.w, pageH: A4.h
      };
    },

    generate: function (resetPage) {
      var self = this;
      var chars = this.charset();
      if (!chars.length) {
        wx.showToast({ title: '请先输入/选择字符', icon: 'none' });
        return;
      }
      var o = this.baseOpts();
      this.setData({ generating: true });
      var prep = isHanziKind
        ? dataMod.ensureChars(chars)
        : Promise.resolve({ data: {}, missing: [] });
      prep.then(function (res) {
        if (isHanziKind && res.missing.length) {
          self.setData({ missingNote: '以下字将用系统字体显示：' + res.missing.join('') });
        } else {
          self.setData({ missingNote: '' });
        }
        o.chars = chars.map(function (ch) {
          return { ch: ch, data: res.data[ch] || null };
        });
        self.layout = Core.layoutCopybook(o);
        self.pages = self.layout.pages;
        if (resetPage) self.pageIndex = 0;
        self.pageIndex = Math.max(0, Math.min(self.pageIndex, self.pages.length - 1));
        self.setData({
          generating: false,
          pageCount: self.pages.length,
          pageIndex: self.pageIndex
        });
        self.drawPage();
      }).catch(function (err) {
        console.error('copybook generate fail', err);
        self.setData({ generating: false });
        wx.showToast({ title: '字帖生成失败', icon: 'none' });
      });
    },

    drawPage: function () {
      if (!this.canvas || !this.pages.length) return;
      var c = this.canvas;
      var w = Math.round(this.data.cssW * this.dpr);
      var scale = w / A4.w;
      var h = Math.round(A4.h * scale);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
      Core.renderCopybookPage(this.ctx, this.pages[this.pageIndex], this.pageIndex, this.baseOpts());
    },

    /* ---------- 事件 ---------- */
    onTextInput: function (e) { this.setData({ text: e.detail.value }); },
    onTextBlur: function () { this.generate(false); },
    onTextConfirm: function () { this.generate(false); },

    onCheckChange: function (e) {
      var vals = e.detail.value || [];
      this.setData({
        upper: vals.indexOf('upper') >= 0,
        lower: vals.indexOf('lower') >= 0,
        digit: vals.indexOf('digit') >= 0
      });
      this.generate(false);
    },

    step: function (e) {
      var field = e.currentTarget.dataset.field;
      var delta = +e.currentTarget.dataset.delta;
      var min = field === 'traceRows' ? 0 : 1;
      var v = Math.max(min, Math.min(8, this.data[field] + delta));
      var patch = {};
      patch[field] = v;
      this.setData(patch);
      this.generate(false);
    },

    onSwitchModel: function (e) { this.setData({ showModel: e.detail.value }); this.generate(false); },
    onSwitchPageNum: function (e) { this.setData({ pageNumber: e.detail.value }); this.generate(false); },
    onDuplexChange: function (e) { this.setData({ duplexIndex: +e.detail.value }); this.generate(false); },
    onGridChange: function (e) { this.setData({ gridIndex: +e.detail.value }); this.generate(false); },
    onSizeChange: function (e) { this.setData({ sizeIndex: +e.detail.value }); this.generate(false); },

    prevPage: function () {
      if (this.pageIndex > 0) {
        this.pageIndex--;
        this.setData({ pageIndex: this.pageIndex });
        this.drawPage();
      }
    },
    nextPage: function () {
      if (this.pageIndex < this.pages.length - 1) {
        this.pageIndex++;
        this.setData({ pageIndex: this.pageIndex });
        this.drawPage();
      }
    },

    savePage: function () {
      if (!this.canvas || !this.pages.length) {
        wx.showToast({ title: '请先生成字帖', icon: 'none' });
        return;
      }
      saveImage.saveCanvasImage(this.canvas, this);
    }
  };
};