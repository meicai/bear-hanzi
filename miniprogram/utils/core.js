/* ============================================================
 * 小熊汉字笔顺 · 渲染核心 (core.js)
 * 平台无关：只依赖 Canvas 2D 上下文（Web canvas / 微信小程序 canvas 2d 均可）。
 * 字形数据：makemeahanzi / hanzi-writer-data（楷体风格矢量笔画 + 笔顺中线）。
 * 数据坐标空间 1024×1024，y 轴向上；屏幕变换 y' = 900 - y。
 * ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BearCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- SVG path 解析（不依赖 Path2D，小程序兼容） ---------- */
  function parsePath(d) {
    var tokens = d.match(/[a-df-z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?/gi) || [];
    var cmds = [], i = 0, x = 0, y = 0, sx = 0, sy = 0, cmd = null, lastC = null, qx = 0, qy = 0;
    function num() { return parseFloat(tokens[i++]); }
    function isCmd(t) { return /^[a-df-z]$/i.test(t); }
    while (i < tokens.length) {
      var t = tokens[i];
      if (isCmd(t)) { cmd = t; i++; }
      else if (cmd === null) { i++; continue; }
      else if (cmd === 'M') cmd = 'L';
      else if (cmd === 'm') cmd = 'l';
      var c = cmd, rel = c === c.toLowerCase(), C = c.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === 'Z') { cmds.push({ c: 'Z' }); x = sx; y = sy; cmd = null; continue; }
      if (C === 'M' || C === 'L') { x = num() + ox; y = num() + oy; cmds.push({ c: C, p: [x, y] }); if (C === 'M') { sx = x; sy = y; } }
      else if (C === 'H') { x = num() + ox; cmds.push({ c: 'L', p: [x, y] }); }
      else if (C === 'V') { y = num() + oy; cmds.push({ c: 'L', p: [x, y] }); }
      else if (C === 'Q') { var x1 = num() + ox, y1 = num() + oy; x = num() + ox; y = num() + oy; cmds.push({ c: 'Q', p: [x1, y1, x, y] }); qx = x1; qy = y1; }
      else if (C === 'T') { var rx = 2 * x - qx, ry = 2 * y - qy; x = num() + ox; y = num() + oy; cmds.push({ c: 'Q', p: [rx, ry, x, y] }); qx = rx; qy = ry; }
      else if (C === 'C') { var a1 = num() + ox, b1 = num() + oy, a2 = num() + ox, b2 = num() + oy; x = num() + ox; y = num() + oy; cmds.push({ c: 'C', p: [a1, b1, a2, b2, x, y] }); qx = a2; qy = b2; }
      else if (C === 'S') { var ra = 2 * x - qx, rb = 2 * y - qy, a2s = num() + ox, b2s = num() + oy; x = num() + ox; y = num() + oy; cmds.push({ c: 'C', p: [ra, rb, a2s, b2s, x, y] }); qx = a2s; qy = b2s; }
      else { i++; }
      lastC = C;
    }
    return cmds;
  }

  function tracePath(ctx, cmds) {
    ctx.beginPath();
    for (var k = 0; k < cmds.length; k++) {
      var s = cmds[k], p = s.p;
      if (s.c === 'M') ctx.moveTo(p[0], p[1]);
      else if (s.c === 'L') ctx.lineTo(p[0], p[1]);
      else if (s.c === 'Q') ctx.quadraticCurveTo(p[0], p[1], p[2], p[3]);
      else if (s.c === 'C') ctx.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
      else if (s.c === 'Z') ctx.closePath();
    }
  }

  /* 数据坐标变换：进入字形局部坐标系 */
  function enterGlyph(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    var s = size / 1024;
    ctx.scale(s, s);
    ctx.translate(0, 900);
    ctx.scale(1, -1);
  }

  /* ---------- 装饰边框：田字格 / 米字格 ---------- */
  /* style: 'solid' 全实线 | 'dashed' 全虚线 | 'outer' 外实里虚 */
  function drawGrid(ctx, x, y, size, type, color, style) {
    if (type === 'none') return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, size / 96);
    var lw = ctx.lineWidth;
    ctx.strokeRect(x + lw / 2, y + lw / 2, size - lw, size - lw);
    var inner = function () {
      ctx.beginPath();
      ctx.moveTo(x + size / 2, y); ctx.lineTo(x + size / 2, y + size);
      ctx.moveTo(x, y + size / 2); ctx.lineTo(x + size, y + size / 2);
      if (type === 'mi') {
        ctx.moveTo(x, y); ctx.lineTo(x + size, y + size);
        ctx.moveTo(x + size, y); ctx.lineTo(x, y + size);
      }
      ctx.stroke();
    };
    if (style === 'dashed') { ctx.setLineDash([size / 24, size / 24]); inner(); }
    else if (style === 'solid') { inner(); }
    else { ctx.setLineDash([size / 24, size / 24]); inner(); } /* outer: 外实里虚 */
    ctx.restore();
  }

  /* ---------- 单字绘制 ----------
   * opts: { fg, trace, upto(已显示笔画数), only(仅显示第几笔,跟随式),
   *         outline(显示轮廓), anim:{index,progress} 正在书写的笔画 } */
  function drawChar(ctx, data, x, y, size, opts) {
    if (!data) return;
    var paths = data._cmds || (data._cmds = data.s.map(parsePath));
    var n = paths.length;
    var upto = opts.upto == null ? n : opts.upto;
    enterGlyph(ctx, x, y, size);
    /* 描红模式：剩余笔画用描红色 */
    if (opts.mode === 'trace') {
      ctx.fillStyle = opts.trace;
      for (var i = upto; i < n; i++) { tracePath(ctx, paths[i]); ctx.fill(); }
    }
    /* 汉字轮廓：描红色描边 */
    if (opts.outline) {
      ctx.strokeStyle = opts.trace;
      ctx.lineWidth = 14;
      ctx.lineJoin = 'round';
      for (var j = 0; j < n; j++) { tracePath(ctx, paths[j]); ctx.stroke(); }
    }
    ctx.fillStyle = opts.fg;
    for (var k = 0; k < Math.min(upto, n); k++) {
      if (opts.only != null && k !== opts.only) continue;
      if (opts.anim && opts.anim.index === k && opts.anim.progress < 1) {
        drawStrokePartial(ctx, data, paths[k], opts.anim.progress);
      } else {
        tracePath(ctx, paths[k]); ctx.fill();
      }
    }
    ctx.restore();
  }

  /* 沿中线逐渐“写出”一笔：裁剪到笔画形状 + 粗圆头折线 */
  function drawStrokePartial(ctx, data, cmds, progress) {
    /* 找到该笔画对应的中线（按索引） */
    var idx = data._cmds.indexOf(cmds);
    var med = data.m[idx];
    if (!med || med.length < 2) { tracePath(ctx, cmds); ctx.fill(); return; }
    ctx.save();
    tracePath(ctx, cmds);
    ctx.clip();
    var total = 0, segs = [];
    for (var i = 1; i < med.length; i++) {
      var dx = med[i][0] - med[i - 1][0], dy = med[i][1] - med[i - 1][1];
      var len = Math.sqrt(dx * dx + dy * dy);
      segs.push(len); total += len;
    }
    var target = total * Math.max(0, Math.min(1, progress));
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 320;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(med[0][0], med[0][1]);
    var acc = 0;
    for (var j = 1; j < med.length; j++) {
      if (acc + segs[j - 1] <= target) { ctx.lineTo(med[j][0], med[j][1]); acc += segs[j - 1]; }
      else {
        var r = (target - acc) / segs[j - 1];
        ctx.lineTo(med[j - 1][0] + (med[j][0] - med[j - 1][0]) * r, med[j - 1][1] + (med[j][1] - med[j - 1][1]) * r);
        break;
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- 笔顺拆分表（笔顺查询） ----------
   * items: [{ch, data}]；每个字展开为 n 笔 → n 个格子。
   * 返回 {width, height, cells}，cells 记录每格内容，便于点击定位。 */
  function layoutSheet(items, o) {
    var cells = [];
    items.forEach(function (it) {
      if (!it.data) return;
      var n = it.data.s.length;
      for (var i = 0; i < n; i++) cells.push({ ch: it.ch, data: it.data, step: i + 1, total: n });
    });
    var cols = Math.max(1, o.perRow);
    var rows = Math.ceil(cells.length / cols) || 1;
    var pad = o.pad == null ? 16 : o.pad;
    var w = pad * 2 + cols * o.cellSize + (cols - 1) * o.gapX;
    var h = pad * 2 + rows * o.cellSize + (rows - 1) * o.gapY;
    return { width: w, height: h, cells: cells, cols: cols, rows: rows, pad: pad };
  }

  function renderSheet(ctx, layout, o) {
    ctx.save();
    if (o.background) { ctx.fillStyle = o.background; ctx.fillRect(0, 0, layout.width, layout.height); }
    layout.cells.forEach(function (cell, idx) {
      var r = Math.floor(idx / layout.cols), c = idx % layout.cols;
      var x = layout.pad + c * (o.cellSize + o.gapX);
      var y = layout.pad + r * (o.cellSize + o.gapY);
      drawGrid(ctx, x, y, o.cellSize, o.gridType, o.gridColor, o.gridStyle);
      var opts = { fg: o.fg, trace: o.trace, mode: o.mode, outline: o.outline, upto: cell.step };
      if (o.mode === 'follow') { opts.only = cell.step - 1; opts.upto = cell.step; }
      drawChar(ctx, cell.data, x, y, o.cellSize, opts);
    });
    ctx.restore();
  }

  /* ---------- 动画演示 / 逐笔显示 的单字画面 ---------- */
  function renderAnimFrame(ctx, W, H, data, o) {
    ctx.clearRect(0, 0, W, H);
    if (o.background) { ctx.fillStyle = o.background; ctx.fillRect(0, 0, W, H); }
    var size = Math.min(W, H) * (o.fill || 0.86);
    var x = (W - size) / 2, y = (H - size) / 2;
    drawGrid(ctx, x, y, size, o.gridType, o.gridColor, o.gridStyle);
    drawChar(ctx, data, x, y, size, {
      fg: o.fg, trace: o.trace, mode: o.mode === 'follow' ? 'follow' : (o.mode || 'cumulative'),
      outline: o.outline, upto: o.upto,
      only: o.mode === 'follow' ? o.upto - 1 : null,
      anim: o.anim || null
    });
  }

  /* ---------- 字帖排版引擎 ----------
   * o: { chars:[{ch,data|null}], rowsPerChar, traceRows, showModel,
   *      pageW, pageH, margin, cellSize, gap, fontMode:'vector'|'font',
   *      font, offsetX, offsetY }
   * 返回 pages: [{ rows: [ {cells:[{ch,data,kind:'model'|'trace'|'empty'}]} ] }] */
  function layoutCopybook(o) {
    var usableW = o.pageW - o.margin * 2;
    var cols = Math.max(1, Math.floor((usableW + o.gap) / (o.cellSize + o.gap)));
    var usableH = o.pageH - o.margin * 2 - o.footerH;
    var rowsPerPage = Math.max(1, Math.floor((usableH + o.gap) / (o.cellSize + o.gap)));
    var pages = [], cur = null, rowIdx = 0;
    function newPage() { cur = { rows: [] }; pages.push(cur); rowIdx = 0; }
    newPage();
    o.chars.forEach(function (it) {
      for (var r = 0; r < o.rowsPerChar; r++) {
        if (rowIdx >= rowsPerPage) newPage();
        var cells = [];
        var isTraceRow = r < o.traceRows;
        for (var c = 0; c < cols; c++) {
          var kind = 'empty';
          if (isTraceRow) kind = 'trace';
          if (r === 0 && c === 0 && o.showModel) kind = 'model';
          cells.push({ ch: it.ch, data: it.data, kind: kind });
        }
        cur.rows.push({ cells: cells });
        rowIdx++;
      }
    });
    return { pages: pages, cols: cols, rowsPerPage: rowsPerPage };
  }

  function renderCopybookPage(ctx, page, pageIndex, o) {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, o.pageW, o.pageH);
    var y = o.margin;
    page.rows.forEach(function (row) {
      var x = o.margin;
      row.cells.forEach(function (cell) {
        drawGrid(ctx, x, y, o.cellSize, o.gridType, o.gridColor, o.gridStyle);
        if (cell.kind !== 'empty') {
          var color = cell.kind === 'model' ? o.fg : o.trace;
          if (cell.data && o.fontMode !== 'font') {
            drawChar(ctx, cell.data, x, y, o.cellSize, { fg: color, trace: color, upto: cell.data.s.length });
          } else {
            ctx.save();
            ctx.fillStyle = color;
            var fs = o.cellSize * 0.78;
            ctx.font = fs + 'px ' + (o.font || 'KaiTi, STKaiti, serif');
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            var ox = (o.offsetX || 0) / 30 * o.cellSize * 0.12;
            var oy = (o.offsetY || 0) / 30 * o.cellSize * 0.12;
            ctx.fillText(cell.ch, x + o.cellSize / 2 + ox, y + o.cellSize / 2 + oy);
            ctx.restore();
          }
        }
        x += o.cellSize + o.gap;
      });
      y += o.cellSize + o.gap;
    });
    if (o.pageNumber) {
      ctx.fillStyle = '#666';
      ctx.font = Math.max(12, o.pageH * 0.012) + 'px sans-serif';
      var num = String(pageIndex + 1);
      var right = !(o.duplex && (pageIndex + 1) % 2 === 0);
      ctx.textAlign = right ? 'right' : 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(num, right ? o.pageW - o.margin : o.margin, o.pageH - o.margin * 0.45);
    }
    ctx.restore();
  }

  /* ---------- 工具 ---------- */
  function strokeCount(data) { return data ? data.s.length : 0; }

  return {
    parsePath: parsePath,
    tracePath: tracePath,
    drawGrid: drawGrid,
    drawChar: drawChar,
    layoutSheet: layoutSheet,
    renderSheet: renderSheet,
    renderAnimFrame: renderAnimFrame,
    layoutCopybook: layoutCopybook,
    renderCopybookPage: renderCopybookPage,
    strokeCount: strokeCount
  };
});