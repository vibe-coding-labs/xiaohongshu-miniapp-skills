/*
 * chart-mini —— 零依赖 Canvas 2D 迷你图表（柱状 / 折线 / 环形）。
 *
 * 为什么不用 ECharts / Chart.js：
 *   容器是 Chrome 61 的离线沙箱，ECharts 的 WebGL 渲染器依赖 Worker + OffscreenCanvas（低版本不可用），
 *   且整包体积大（>400 KiB），首屏预算 2 MiB 会被吃掉一大截。这里只做「数据 → 绘制调用」，
 *   DOM 标签、图例、动画交给调用方（配合 anim-lite），可裁剪。
 *
 * 用法（经典脚本，复制到项目里用 <script src> 引入）：
 *   var chart = ChartMini.bar(ctx, { data: [12, 30, 8], labels: ['A','B','C'], width: 320, height: 180 });
 *   ChartMini.line(ctx, { series: [{ name:'我', data:[1,3,2] }], width: 320, height: 180 });
 *   ChartMini.donut(ctx, { data: [{value: 60, label:'完成'}, {value: 40}], width: 200, height: 200 });
 *
 * 每个函数返回 { padding, plot, scale } 便于上层加图例/交互；不写 requestAnimationFrame，
 * 需要入场动画时用 anim-lite 逐帧传入 progress 重绘。
 *
 * 兼容 Chrome 61 / ES2017；不访问网络、不触碰 DOM 存储。
 */

(function (global) {
  "use strict";

  var DEFAULTS = {
    width: 320,
    height: 180,
    padding: 28,
    fontSize: 11,
    color: "#ff2442",
    axisColor: "#d8d8de",
    textColor: "#55555e",
    background: null,
    font: "-apple-system, 'PingFang SC', 'Helvetica Neue', sans-serif"
  };

  function opt(options, key) {
    return options && options[key] !== undefined ? options[key] : DEFAULTS[key];
  }

  function numberOf(value) {
    var n = Number(value);
    return isFinite(n) ? n : 0;
  }

  function finiteList(data) {
    var out = [];
    for (var i = 0; i < (data ? data.length : 0); i += 1) out.push(numberOf(data[i]));
    return out;
  }

  function maxOf(list) {
    var max = 0;
    for (var i = 0; i < list.length; i += 1) if (list[i] > max) max = list[i];
    return max > 0 ? max : 1;
  }

  function minOf(list) {
    var min = Infinity;
    for (var i = 0; i < list.length; i += 1) if (list[i] < min) min = list[i];
    return isFinite(min) ? min : 0;
  }

  function clear(ctx, options, width, height) {
    if (ctx.clearRect) ctx.clearRect(0, 0, width, height);
    if (opt(options, "background")) {
      ctx.fillStyle = opt(options, "background");
      ctx.fillRect(0, 0, width, height);
    }
  }

  function setFont(ctx, size, color) {
    ctx.font = size + "px " + DEFAULTS.font;
    ctx.fillStyle = color;
    if ("textBaseline" in ctx) ctx.textBaseline = "middle";
  }

  // 取「好看」的刻度上限：1/2/5 × 10^n
  function niceMax(max) {
    if (max <= 0) return 1;
    var pow = Math.pow(10, Math.floor(Math.log(max) / Math.LN10));
    var scaled = max / pow;
    var step = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10;
    return step * pow;
  }

  function drawAxes(ctx, padding, plot, options, max, height) {
    ctx.strokeStyle = opt(options, "axisColor");
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, height - padding);
    ctx.lineTo(plot.x + plot.w, height - padding);
    ctx.stroke();

    setFont(ctx, opt(options, "fontSize"), opt(options, "textColor"));
    for (var i = 0; i <= 2; i += 1) {
      var value = max * i / 2;
      var y = height - padding - (plot.h * i) / 2;
      ctx.fillText(formatNumber(value), 2, y);
      if (i > 0 && i < 2) {
        ctx.strokeStyle = opt(options, "axisColor");
        ctx.beginPath();
        ctx.moveTo(padding, y);
        ctx.lineTo(plot.x + plot.w, y);
        ctx.globalAlpha = 0.35;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  function formatNumber(value) {
    var n = Number(value);
    if (!isFinite(n)) return "0";
    if (Math.abs(n) >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, "") + "万";
    return String(Math.round(n * 10) / 10);
  }

  /** 柱状图：单系列数值 + 可选标签。 */
  function bar(ctx, options) {
    var width = opt(options, "width");
    var height = opt(options, "height");
    var padding = opt(options, "padding");
    var data = finiteList(options && options.data);
    var labels = (options && options.labels) || [];
    var plot = { x: padding, y: padding, w: width - padding * 2, h: height - padding * 2 };
    clear(ctx, options, width, height);
    if (!data.length) return { empty: true, padding: padding, plot: plot };
    var max = niceMax(maxOf(data));
    drawAxes(ctx, padding, plot, options, max, height);

    var slot = plot.w / data.length;
    var barWidth = Math.max(2, slot * 0.62);
    setFont(ctx, opt(options, "fontSize"), opt(options, "textColor"));
    for (var i = 0; i < data.length; i += 1) {
      var barHeight = (data[i] / max) * plot.h;
      var x = plot.x + slot * i + (slot - barWidth) / 2;
      var y = height - padding - barHeight;
      ctx.fillStyle = colorAt(options, i);
      ctx.fillRect(x, y, barWidth, barHeight);
      if (labels[i] !== undefined) {
        setFont(ctx, opt(options, "fontSize"), opt(options, "textColor"));
        ctx.fillText(String(labels[i]), x + barWidth / 2 - String(labels[i]).length * 3, height - padding + 10);
      }
    }
    return { padding: padding, plot: plot, max: max };
  }

  function colorAt(options, index) {
    var palette = options && options.palette;
    if (palette && palette.length) return palette[index % palette.length];
    return opt(options, "color");
  }

  /** 折线图：一条或多条 series，area 可选填充。 */
  function line(ctx, options) {
    var width = opt(options, "width");
    var height = opt(options, "height");
    var padding = opt(options, "padding");
    var series = (options && options.series) || [{ name: "", data: options && options.data }];
    var plot = { x: padding, y: padding, w: width - padding * 2, h: height - padding * 2 };
    clear(ctx, options, width, height);
    var all = [];
    for (var s = 0; s < series.length; s += 1) all = all.concat(finiteList(series[s] && series[s].data));
    if (!all.length) return { empty: true, padding: padding, plot: plot };
    var max = niceMax(maxOf(all));
    drawAxes(ctx, padding, plot, options, max, height);

    for (var k = 0; k < series.length; k += 1) {
      var data = finiteList(series[k] && series[k].data);
      if (!data.length) continue;
      var stepX = data.length > 1 ? plot.w / (data.length - 1) : plot.w;
      var color = colorAt(options, k);
      var pts = data.map(function (value, i) {
        return { x: plot.x + stepX * i, y: height - padding - (value / max) * plot.h };
      });
      if (options && options.area) {
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, height - padding);
        for (var a = 0; a < pts.length; a += 1) ctx.lineTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[pts.length - 1].x, height - padding);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var b = 1; b < pts.length; b += 1) ctx.lineTo(pts[b].x, pts[b].y);
      ctx.stroke();
    }
    return { padding: padding, plot: plot, max: max };
  }

  /** 环形图：各段 value 占比。 */
  function donut(ctx, options) {
    var width = opt(options, "width");
    var height = opt(options, "height");
    var data = (options && options.data) || [];
    clear(ctx, options, width, height);
    var total = 0;
    for (var i = 0; i < data.length; i += 1) total += Math.max(0, numberOf(data[i] && data[i].value));
    var cx = width / 2;
    var cy = height / 2;
    var radius = Math.min(width, height) / 2 - 4;
    var inner = radius * (options && options.innerRatio !== undefined ? options.innerRatio : 0.62);
    if (total <= 0 || !radius) return { empty: true };
    var angle = -Math.PI / 2;
    for (var j = 0; j < data.length; j += 1) {
      var part = Math.max(0, numberOf(data[j] && data[j].value)) / total;
      if (part <= 0) continue;
      var end = angle + part * Math.PI * 2;
      var fill = (data[j] && data[j].color) || colorAt(options, j);
      drawArc(ctx, cx, cy, radius, inner, angle, end, fill);
      angle = end;
    }
    return { total: total, center: { x: cx, y: cy }, radius: radius };
  }

  function drawArc(ctx, cx, cy, outer, inner, from, to, fill) {
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(from) * outer, cy + Math.sin(from) * outer);
    ctx.arc(cx, cy, outer, from, to, false);
    if (inner > 0) {
      ctx.lineTo(cx + Math.cos(to) * inner, cy + Math.sin(to) * inner);
      ctx.arc(cx, cy, inner, to, from, true);
    } else {
      ctx.lineTo(cx, cy);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  /** 按 DPR 设置画布实际像素尺寸；返回逻辑尺寸，绘制时直接用 CSS 像素坐标。 */
  function fitDevicePixelRatio(canvas, width, height) {
    var ratio = global.devicePixelRatio || 1;
    if (ratio > 2) ratio = 2; // 老机型 >2 的 DPR 只增加填充率负担
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    if (canvas.style) {
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
    }
    var ctx = canvas.getContext("2d");
    if (ctx && ctx.setTransform) ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { width: width, height: height, ratio: ratio };
  }

  global.ChartMini = {
    bar: bar,
    line: line,
    donut: donut,
    fitDevicePixelRatio: fitDevicePixelRatio,
    formatNumber: formatNumber,
    niceMax: niceMax
  };
})(typeof window !== "undefined" ? window : this);
