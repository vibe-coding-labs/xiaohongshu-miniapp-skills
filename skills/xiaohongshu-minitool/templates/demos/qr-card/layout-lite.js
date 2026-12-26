/**
 * layout-lite —— 零依赖的文字排版与自适应布局工具（约 5 KiB）。
 *
 * 解决小工具里高频出现的四件事：
 *   1. 文字按最大宽度折行（Canvas 出图 / 分享卡片必须自己算，浏览器不会帮你）；
 *   2. 把一段文字塞进固定盒子（自动缩字号，直到塞得下）；
 *   3. 安全区 + 顶部胶囊的内容区计算；
 *   4. 九宫格 / 瀑布流式的自动排布（小游戏、图墙、贴纸页）。
 *
 * 为什么不引第三方：text-wrap 类库多依赖 CSS 或 DOM 测量，Canvas 出图场景用不上；
 * 布局库（Masonry 等）体积都在 10 KiB 以上且依赖 DOM 事件。这里只做纯计算 + 少量 DOM。
 *
 * 用法：
 *   var ctx = canvas.getContext("2d");
 *   ctx.font = "16px sans-serif";
 *   Layout.wrapText(ctx, "一段很长的文案…", 300)            // → ["第一行", "第二行"]
 *   Layout.fitText(ctx, "标题", 240, 32, 16)                 // → { fontSize, lines }
 *   Layout.measureAndDraw(ctx, text, { x: 20, y: 40, maxWidth: 300, maxLines: 3 })
 *   var cells = Layout.grid({ count: 9, width: 375, height: 600, columns: 3, gap: 8 })
 *   Layout.applySafeArea()
 *
 * 兼容 Chrome 61 / ES2017。
 */
(function (global) {
  'use strict';

  // ---- 1. 折行 ----
  // 中英混排：中文/全角标点逐字断行，拉丁文按单词断行；超长单词（URL）按字符强拆。
  var NO_BREAK_BEFORE = '，。、；：？！）】》”’%…·,.;:?!)]}>';

  function isCjk(ch) {
    var code = ch.charCodeAt(0);
    return (code >= 0x2e80 && code <= 0x9fff) || (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xff60) || (code >= 0x3000 && code <= 0x303f);
  }

  function tokenize(text) {
    var tokens = [];
    var latin = '';
    for (var i = 0; i < text.length; i += 1) {
      var ch = text[i];
      if (ch === '\n') {
        if (latin) { tokens.push(latin); latin = ''; }
        tokens.push('\n');
        continue;
      }
      if (isCjk(ch) || ch === ' ') {
        if (latin) { tokens.push(latin); latin = ''; }
        tokens.push(ch);
      } else {
        latin += ch;
      }
    }
    if (latin) tokens.push(latin);
    return tokens;
  }

  /**
   * 按像素宽度折行。ctx 需要已设置好 font；scale 可放大测量精度（默认 1）。
   * 返回字符串数组；显式 \n 会强制换行。
   */
  function wrapText(ctx, text, maxWidth) {
    var source = String(text === undefined || text === null ? '' : text);
    if (!source) return [];
    var lines = [];
    var line = '';
    function pushLine() {
      if (line) lines.push(line);
      line = '';
    }
    var paragraphs = source.split('\n');
    for (var p = 0; p < paragraphs.length; p += 1) {
      if (p > 0) pushLine();
      var tokens = tokenize(paragraphs[p]);
      for (var t = 0; t < tokens.length; t += 1) {
        var token = tokens[t];
        if (token === ' ') {
          if (line) line += ' ';
          continue;
        }
        var candidate = line + token;
        if (ctx.measureText(candidate).width <= maxWidth) {
          line = candidate;
          continue;
        }
        // 行首标点不换行（避免「。」独自一行）
        if (line && NO_BREAK_BEFORE.indexOf(token) !== -1 && ctx.measureText(line + token).width <= maxWidth + 0.5) {
          line = candidate;
          continue;
        }
        if (line) pushLine();
        // 单个 token 仍超宽 → 按字符硬拆
        var rest = token;
        while (rest && ctx.measureText(rest).width > maxWidth) {
          var cut = 1;
          while (cut < rest.length && ctx.measureText(rest.slice(0, cut + 1)).width <= maxWidth) cut += 1;
          if (cut <= 1) cut = 1;
          lines.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
        line = rest;
      }
    }
    pushLine();
    return lines;
  }

  /**
   * 把文字塞进盒子：从 fontSize 开始按 step 缩小，直到行数 ≤ maxLines 且每行 ≤ maxWidth。
   * 返回 { fontSize, lines, width, height }。fontFamily 用于逐次重设 ctx.font。
   */
  function fitText(ctx, text, maxWidth, maxLines, options) {
    var opts = options || {};
    var fontFamily = opts.fontFamily || 'sans-serif';
    var weight = opts.weight || 'normal';
    var step = opts.step || 1;
    var start = opts.fontSize || Math.max(12, Math.round(maxWidth / 8));
    var min = opts.minFontSize || 10;
    var size = start;
    while (size >= min) {
      ctx.font = weight + ' ' + size + 'px ' + fontFamily;
      var lines = wrapText(ctx, text, maxWidth);
      var widest = 0;
      for (var i = 0; i < lines.length; i += 1) widest = Math.max(widest, ctx.measureText(lines[i]).width);
      if (lines.length <= maxLines && widest <= maxWidth) {
        return {
          fontSize: size,
          lines: lines,
          width: widest,
          height: (lines.length * size) * (opts.lineHeight || 1.4)
        };
      }
      size -= step;
    }
    return { fontSize: min, lines: [], width: 0, height: 0 };
  }

  /**
   * 折行并绘制。opts: x, y, maxWidth, fontFamily, fontSize, weight, lineHeight,
   * maxLines（超出截断并加省略号）, align（'left'|'center'|'right'）, color, ellipsis。
   * 返回实际绘制的行数。
   */
  function measureAndDraw(ctx, text, opts) {
    var o = opts || {};
    var size = o.fontSize || 16;
    var family = o.fontFamily || 'sans-serif';
    ctx.font = (o.weight || 'normal') + ' ' + size + 'px ' + family;
    var lines = wrapText(ctx, text, o.maxWidth || 320);
    var maxLines = o.maxLines || 0;
    if (maxLines > 0 && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[lines.length - 1] || '';
      var dots = o.ellipsis === false ? '' : '…';
      while (last && ctx.measureText(last + dots).width > (o.maxWidth || 320)) {
        last = last.slice(0, -1);
      }
      lines[lines.length - 1] = last + dots;
    }
    var lineHeight = size * (o.lineHeight || 1.4);
    var align = o.align || 'left';
    var x = o.x || 0;
    var y = o.y || 0;
    if (o.color) ctx.fillStyle = o.color;
    for (var i = 0; i < lines.length; i += 1) {
      var lineWidth = ctx.measureText(lines[i]).width;
      var drawX = x;
      if (align === 'center') drawX = x + ((o.maxWidth || 320) - lineWidth) / 2;
      else if (align === 'right') drawX = x + (o.maxWidth || 320) - lineWidth;
      ctx.fillText(lines[i], drawX, y + lineHeight * i + size);
    }
    return lines.length;
  }

  // ---- 2. 网格排布 ----
  /**
   * 自动九宫格 / 行列排布。opts: count, width, height, columns（默认按宽度自适应）,
   * gap, padding, aspect（格子高宽比，给了就忽略 height）。
   * 返回 [{ x, y, width, height, index }]。
   */
  function grid(opts) {
    var o = opts || {};
    var count = Math.max(0, o.count || 0);
    if (!count) return [];
    var padding = typeof o.padding === 'number' ? o.padding : 0;
    var gap = typeof o.gap === 'number' ? o.gap : 8;
    var totalWidth = (o.width || 320) - padding * 2;
    var columns = o.columns || Math.max(1, Math.round(Math.sqrt(count * (o.height || totalWidth) / totalWidth)));
    columns = Math.min(columns, count);
    var cellWidth = (totalWidth - gap * (columns - 1)) / columns;
    var cellHeight = o.aspect ? cellWidth / o.aspect : cellWidth;
    var cells = [];
    for (var i = 0; i < count; i += 1) {
      var col = i % columns;
      var row = Math.floor(i / columns);
      cells.push({
        index: i,
        x: padding + col * (cellWidth + gap),
        y: padding + row * (cellHeight + gap),
        width: cellWidth,
        height: cellHeight
      });
    }
    return cells;
  }

  // ---- 3. 安全区 ----
  /**
   * 读取 window.xhs.launchOptions 的安全区，写入 CSS 变量。
   * 必须走平台 API（浏览器 window.innerHeight 在容器里不可靠）。
   * 返回 Promise<{ top, bottom, contentTop }>；平台缺失时返回 0 并保持 CSS 兜底。
   */
  function applySafeArea() {
    var platform = global.XhsPlatform;
    if (!platform || typeof platform.applySafeArea !== 'function') {
      return global.Promise ? global.Promise.resolve({ top: 0, bottom: 0 }) : null;
    }
    return platform.applySafeArea();
  }

  /**
   * 两栏自适应：按容器宽度与最小可读宽度决定列数（1~3），返回列宽与间距。
   * opts: width, minColumn（默认可读宽度 140）, maxColumns（默认 3）, gap（默认 12）。
   */
  function columns(opts) {
    var o = opts || {};
    var width = o.width || 320;
    var minColumn = o.minColumn || 140;
    var maxColumns = o.maxColumns || 3;
    var gap = typeof o.gap === 'number' ? o.gap : 12;
    var count = Math.floor((width + gap) / (minColumn + gap));
    count = Math.max(1, Math.min(count, maxColumns));
    return { count: count, width: (width - gap * (count - 1)) / count, gap: gap };
  }

  global.Layout = {
    wrapText: wrapText,
    fitText: fitText,
    measureAndDraw: measureAndDraw,
    grid: grid,
    applySafeArea: applySafeArea,
    columns: columns
  };
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this)));
