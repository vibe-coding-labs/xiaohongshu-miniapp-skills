/*
 * qr-lite —— 零依赖二维码生成（编码侧），另带「绘制 / SVG」小工具。
 *
 * 为什么自己带上：容器不能联网，npm 上的 qrcode 系列包带 Node 依赖或现代语法（可选链、类字段），
 * 直接放进产物既不符合「经典脚本 / ES2017」也不便审计。这份是 ES2017 子集实现，覆盖
 * byte 模式 + 自动版本（1–10）+ 纠错等级 L/M/Q/H + 8 种掩码寻优；字符串按 UTF-8 编码（中文可用）。
 *
 * 用法：
 *   var qr = QrLite.encode('https://example.com', { ecLevel: 'M' });   // { size, modules, version, ecLevel, mask }
 *   QrLite.draw(canvas, qr, { scale: 4, margin: 4, dark: '#111', light: '#fff' });
 *   QrLite.toSvg(qr, { scale: 4, margin: 4 });                          // 返回 <svg> 字符串
 *
 * 体积：约 12 KB 源码，无外部依赖。不支持：Kanji/Han/数字/字母数字模式的容量优化（统一 byte 模式，
 * 容量略低但对中文足够），版本 >10（byte 模式 L 级最多 271 字节）。
 * 兼容 Chrome 61 / ES2017；纯计算，不访问网络（draw/toSvg 除外）。
 */

(function (global) {
  "use strict";

  // ---- GF(256) 与 Reed-Solomon ----
  var EXP = new Array(512);
  var LOG = new Array(256);
  (function initTables() {
    var x = 1;
    for (var i = 0; i < 255; i += 1) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j += 1) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  /**
   * 生成多项式 ∏(x - α^i)（i = 0..degree-1）去掉首项 1 后的 degree 个系数。
   * 构造方式与 Project Nayuki 的实现一致：coefficients 从低位排到高位，
   * 迭代中「乘以 root 再叠加高位项」，最后一项恒为 1。
   */
  function rsGenerator(degree) {
    var coefficients = new Array(degree);
    for (var z = 0; z < degree - 1; z += 1) coefficients[z] = 0;
    coefficients[degree - 1] = 1;
    var root = 1;
    for (var i = 0; i < degree; i += 1) {
      for (var j = 0; j < degree; j += 1) {
        coefficients[j] = gfMul(coefficients[j], root);
        if (j + 1 < degree) coefficients[j] ^= coefficients[j + 1];
      }
      root = gfMul(root, 2);
    }
    return coefficients;
  }

  /** Reed-Solomon 余数（即纠错码字）：把 data 当多项式，对生成多项式取模。 */
  function rsRemainder(data, coefficients) {
    var result = new Array(coefficients.length);
    for (var i = 0; i < result.length; i += 1) result[i] = 0;
    for (var d = 0; d < data.length; d += 1) {
      var factor = data[d] ^ result[0];
      for (var r = 0; r < result.length - 1; r += 1) result[r] = result[r + 1];
      result[result.length - 1] = 0;
      if (factor !== 0) {
        for (var p = 0; p < coefficients.length; p += 1) result[p] ^= gfMul(coefficients[p], factor);
      }
    }
    return result;
  }

  // ---- 版本容量表（ISO/IEC 18004 附录 D，版本 1–10）----
  // [ecPerBlock, n1, d1, n2, d2]：全局 ec 码字数、组1 块数/每块数据码字数、组2 块数/每块数据码字数
  // 表索引（L/M/Q/H 列顺序，见 ISO 18004 附录 D）
  var EC_LEVELS = { L: 0, M: 1, Q: 2, H: 3 };
  // 格式信息里的纠错等级编码（ISO 18004 §8.9）：L=01、M=00、Q=11、H=10。
  // 注意与表索引顺序不同，二者不能混用。
  var EC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
  var EC_TABLE = [
    null,
    [[7, 1, 19, 0, 0], [10, 1, 16, 0, 0], [13, 1, 13, 0, 0], [17, 1, 9, 0, 0]],
    [[10, 1, 34, 0, 0], [16, 1, 28, 0, 0], [22, 1, 22, 0, 0], [28, 1, 16, 0, 0]],
    [[15, 1, 55, 0, 0], [26, 1, 44, 0, 0], [18, 2, 17, 0, 0], [22, 2, 13, 0, 0]],
    [[20, 1, 80, 0, 0], [18, 2, 32, 0, 0], [26, 2, 24, 0, 0], [16, 4, 9, 0, 0]],
    [[26, 1, 108, 0, 0], [24, 2, 43, 0, 0], [18, 2, 15, 2, 16], [22, 2, 11, 2, 12]],
    [[18, 2, 68, 0, 0], [16, 4, 27, 0, 0], [24, 4, 19, 0, 0], [28, 4, 15, 0, 0]],
    [[20, 2, 78, 0, 0], [18, 4, 31, 0, 0], [18, 2, 14, 4, 15], [26, 4, 13, 1, 14]],
    [[24, 2, 97, 0, 0], [22, 2, 38, 2, 39], [22, 4, 18, 2, 19], [26, 4, 14, 2, 15]],
    [[30, 2, 116, 0, 0], [22, 3, 36, 2, 37], [20, 4, 16, 4, 17], [24, 4, 12, 4, 13]],
    [[18, 2, 68, 2, 69], [26, 4, 43, 1, 44], [24, 6, 19, 2, 20], [28, 6, 15, 2, 16]]
  ];
  var ALIGN_ROWS = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  function dataCapacity(version, ecIndex) {
    var t = EC_TABLE[version][ecIndex];
    return t[1] * t[2] + t[3] * t[4];
  }

  function utf8Bytes(text) {
    var out = [];
    for (var i = 0; i < text.length; i += 1) {
      var code = text.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
        var low = text.charCodeAt(i + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
          i += 1;
        }
      }
      if (code < 0x80) out.push(code);
      else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      else if (code < 0x10000) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      else out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
    return out;
  }

  function encodeData(bytes, version, ecIndex) {
    var capacity = dataCapacity(version, ecIndex);
    var countBits = version <= 9 ? 8 : 16;
    var bits = [];
    function put(value, length) {
      for (var i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
    }
    put(4, 4); // byte 模式
    put(bytes.length, countBits);
    for (var i = 0; i < bytes.length; i += 1) put(bytes[i], 8);
    var rest = capacity * 8 - bits.length;
    put(0, Math.min(4, rest));
    while (bits.length % 8 !== 0) bits.push(0);
    var data = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byte = 0;
      for (var j = 0; j < 8; j += 1) byte = (byte << 1) | bits[b + j];
      data.push(byte);
    }
    var pad = 0;
    while (data.length < capacity) {
      data.push(pad & 1 ? 0x11 : 0xec);
      pad += 1;
    }
    return data;
  }

  // 分块 + RS 纠错 + 交错排布
  function interleave(data, version, ecIndex) {
    var t = EC_TABLE[version][ecIndex];
    var ecPerBlock = t[0];
    var n1 = t[1];
    var d1 = t[2];
    var n2 = t[3];
    var d2 = t[4];
    var generator = rsGenerator(ecPerBlock);
    var blocks = [];
    var offset = 0;
    var b;
    for (b = 0; b < n1; b += 1) { blocks.push(data.slice(offset, offset + d1)); offset += d1; }
    for (b = 0; b < n2; b += 1) { blocks.push(data.slice(offset, offset + d2)); offset += d2; }

    var ecBlocks = [];
    for (b = 0; b < blocks.length; b += 1) ecBlocks.push(rsRemainder(blocks[b], generator));

    var maxData = Math.max(d1, n2 ? d2 : d1);
    var merged = [];
    var col;
    for (col = 0; col < maxData; col += 1) {
      for (b = 0; b < blocks.length; b += 1) if (col < blocks[b].length) merged.push(blocks[b][col]);
    }
    for (col = 0; col < ecPerBlock; col += 1) {
      for (b = 0; b < blocks.length; b += 1) merged.push(ecBlocks[b][col]);
    }
    return merged;
  }

  // ---- 矩阵与功能图形 ----
  function createMatrix(version) {
    var size = 17 + version * 4;
    var m = [];
    for (var y = 0; y < size; y += 1) m.push(new Array(size).fill(null));
    return m;
  }

  function setFunction(m, x, y, value) {
    if (x < 0 || y < 0 || y >= m.length || x >= m.length) return;
    m[y][x] = value ? 1 : 0;
  }

  // 9×9：7×7 定位图形 + 1 模块白色分隔
  function placeFinder(m, cx, cy) {
    for (var dy = -4; dy <= 4; dy += 1) {
      for (var dx = -4; dx <= 4; dx += 1) {
        var ring = Math.max(Math.abs(dx), Math.abs(dy));
        setFunction(m, cx + dx, cy + dy, ring !== 2 && ring !== 4);
      }
    }
  }

  function placeAlignment(m, version) {
    var centers = ALIGN_ROWS[version];
    if (!centers || !centers.length) return;
    var n = centers.length;
    for (var i = 0; i < n; i += 1) {
      for (var j = 0; j < n; j += 1) {
        var isCorner = (i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0);
        if (isCorner) continue;
        for (var dy = -2; dy <= 2; dy += 1) {
          for (var dx = -2; dx <= 2; dx += 1) {
            setFunction(m, centers[i] + dx, centers[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      }
    }
  }

  function placeTiming(m) {
    for (var i = 8; i < m.length - 8; i += 1) {
      setFunction(m, i, 6, i % 2 === 0);
      setFunction(m, 6, i, i % 2 === 0);
    }
  }

  function reserveFormat(m) {
    var size = m.length;
    for (var i = 0; i <= 8; i += 1) {
      if (i === 6) continue; // 行列 6 是 timing
      setFunction(m, 8, i, 0);
      setFunction(m, i, 8, 0);
    }
    for (var k = 0; k <= 7; k += 1) setFunction(m, size - 1 - k, 8, 0);
    for (var v = 0; v <= 6; v += 1) setFunction(m, 8, size - 1 - v, 0);
    setFunction(m, 8, size - 8, 1); // 暗模块
  }

  function BCH_FORMAT(mask, formatEc) {
    var data = (formatEc << 3) | mask;
    var rem = data;
    for (var i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }

  function applyFormat(m, mask, formatEc) {
    var bits = BCH_FORMAT(mask, formatEc);
    var size = m.length;
    function bit(i) { return (bits >> i) & 1; }
    // 第一份副本：左上角，绕开 (8,6)/(6,8) 两个 timing 模块
    for (var i = 0; i <= 5; i += 1) setFunction(m, 8, i, bit(i));
    setFunction(m, 8, 7, bit(6));
    setFunction(m, 8, 8, bit(7));
    setFunction(m, 7, 8, bit(8));
    for (var j = 9; j <= 14; j += 1) setFunction(m, 14 - j, 8, bit(j));
    // 第二份副本：右上（列 size-1..size-8，第 8 行）
    for (var k = 0; k <= 7; k += 1) setFunction(m, size - 1 - k, 8, bit(k));
    // 第二份副本：左下（第 8 列，行 size-7..size-1），bit14 在 size-8 行、bit0 在最底行
    for (var kk = 8; kk <= 14; kk += 1) setFunction(m, 8, size - 15 + kk, bit(kk));
    setFunction(m, 8, size - 8, 1);
  }

  // 版本信息（仅版本 ≥7）
  function BCH_VERSION(version) {
    var rem = version;
    for (var i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    return (version << 12) | rem;
  }

  function placeVersion(m, version) {
    if (version < 7) return;
    var bits = BCH_VERSION(version);
    var size = m.length;
    for (var i = 0; i < 18; i += 1) {
      var value = (bits >> i) & 1;
      var a = size - 11 + (i % 3);
      var b = Math.floor(i / 3);
      setFunction(m, a, b, value);
      setFunction(m, b, a, value);
    }
  }

  var MASKS = [
    function (x, y) { return (x + y) % 2 === 0; },
    function (x, y) { return y % 2 === 0; },
    function (x, y) { return x % 3 === 0; },
    function (x, y) { return (x + y) % 3 === 0; },
    function (x, y) { return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0; },
    function (x, y) { return ((x * y) % 2) + ((x * y) % 3) === 0; },
    function (x, y) { return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; },
    function (x, y) { return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; }
  ];

  function placeData(m, codewords, maskFn) {
    var bits = [];
    for (var i = 0; i < codewords.length; i += 1) {
      for (var b = 7; b >= 0; b -= 1) bits.push((codewords[i] >> b) & 1);
    }
    var idx = 0;
    var size = m.length;
    var upward = true;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right -= 1;
      for (var step = 0; step < size; step += 1) {
        var y = upward ? size - 1 - step : step;
        for (var pair = 0; pair < 2; pair += 1) {
          var x = right - pair;
          if (m[y][x] !== null) continue;
          var value = bits[idx] || 0;
          idx += 1;
          if (maskFn(x, y)) value ^= 1;
          m[y][x] = value;
        }
      }
      upward = !upward;
    }
  }

  // 惩罚分（Nayuki 风格四条规则的近似实现，仅用于选掩码）
  function penalty(m) {
    var size = m.length;
    var score = 0;
    var x;
    var y;
    for (y = 0; y < size; y += 1) {
      var run = 1;
      for (x = 1; x < size; x += 1) {
        if (m[y][x] === m[y][x - 1]) run += 1;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }
    for (x = 0; x < size; x += 1) {
      var runV = 1;
      for (y = 1; y < size; y += 1) {
        if (m[y][x] === m[y - 1][x]) runV += 1;
        else {
          if (runV >= 5) score += runV - 2;
          runV = 1;
        }
      }
      if (runV >= 5) score += runV - 2;
    }
    for (y = 0; y < size - 1; y += 1) {
      for (x = 0; x < size - 1; x += 1) {
        var v = m[y][x];
        if (v === m[y][x + 1] && v === m[y + 1][x] && v === m[y + 1][x + 1]) score += 3;
      }
    }
    var dark = 0;
    for (y = 0; y < size; y += 1) for (x = 0; x < size; x += 1) if (m[y][x]) dark += 1;
    var ratioPercent = Math.floor((dark * 200) / (size * size));
    score += Math.abs(ratioPercent - 100) / 5 * 10;
    return score;
  }

  /** 编码：返回 { size, modules(0/1 二维数组), version, ecLevel, mask }。 */
  function encode(text, options) {
    var options_ = options || {};
    var ecLevel = String(options_.ecLevel || "M").toUpperCase();
    var ecIndex = EC_LEVELS[ecLevel];
    var formatEc = EC_FORMAT_BITS[ecLevel];
    if (ecIndex === undefined) throw new Error("ecLevel 只能是 L/M/Q/H");
    var bytes = utf8Bytes(String(text));
    var version = 1;
    while (version <= 10 && bytes.length + 2 > dataCapacity(version, ecIndex)) version += 1;
    if (version > 10) throw new Error("内容过长：byte 模式在版本 10 / " + ecLevel + " 下最多 " + (dataCapacity(10, ecIndex) - 2) + " 字节");

    var codewords = interleave(encodeData(bytes, version, ecIndex), version, ecIndex);
    var best = null;
    var forcedMask = options_.mask;
    for (var mask = 0; mask < 8; mask += 1) {
      if (forcedMask !== undefined && forcedMask !== mask) continue;
      var m = createMatrix(version);
      placeFinder(m, 3, 3);
      placeFinder(m, m.length - 4, 3);
      placeFinder(m, 3, m.length - 4);
      placeAlignment(m, version);
      placeTiming(m);
      reserveFormat(m);
      placeVersion(m, version);
      placeData(m, codewords, MASKS[mask]);
      applyFormat(m, mask, formatEc);
      var s = penalty(m);
      if (!best || s < best.score) best = { score: s, mask: mask, modules: m };
    }

    return {
      text: String(text),
      version: version,
      ecLevel: ecLevel,
      mask: best.mask,
      size: best.modules.length,
      modules: best.modules
    };
  }

  /** 绘制到 canvas：scale = 每模块像素，margin = 静区模块数（标准 4）。 */
  function draw(canvas, qr, options) {
    var options_ = options || {};
    var scale = options_.scale || 4;
    var margin = options_.margin === undefined ? 4 : options_.margin;
    var total = (qr.size + margin * 2) * scale;
    canvas.width = total;
    canvas.height = total;
    if (canvas.style) {
      canvas.style.width = total + "px";
      canvas.style.height = total + "px";
    }
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = options_.light || "#ffffff";
    ctx.fillRect(0, 0, total, total);
    ctx.fillStyle = options_.dark || "#111111";
    for (var y = 0; y < qr.size; y += 1) {
      for (var x = 0; x < qr.size; x += 1) {
        if (qr.modules[y][x]) ctx.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale);
      }
    }
    return { width: total, height: total };
  }

  /** 输出 SVG 字符串（可拼成 data:image/svg+xml，用于 <img> 或 Canvas 贴图）。 */
  function toSvg(qr, options) {
    var options_ = options || {};
    var scale = options_.scale || 4;
    var margin = options_.margin === undefined ? 4 : options_.margin;
    var size = qr.size;
    var total = (size + margin * 2) * scale;
    var rects = [];
    for (var y = 0; y < size; y += 1) {
      var runStart = -1;
      for (var x = 0; x <= size; x += 1) {
        var dark = x < size && qr.modules[y][x];
        if (dark && runStart < 0) runStart = x;
        if (!dark && runStart >= 0) {
          rects.push('<rect x="' + ((runStart + margin) * scale) + '" y="' + ((y + margin) * scale) +
            '" width="' + ((x - runStart) * scale) + '" height="' + scale + '"/>');
          runStart = -1;
        }
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + total + '" height="' + total +
      '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges">' +
      '<rect width="100%" height="100%" fill="' + (options_.light || "#ffffff") + '"/>' +
      '<g fill="' + (options_.dark || "#111111") + '">' + rects.join("") + "</g></svg>";
  }

  global.QrLite = {
    encode: encode,
    draw: draw,
    toSvg: toSvg,
    utf8Bytes: utf8Bytes,
    dataCapacity: dataCapacity,
    version: "1.1.0"
  };
})(typeof window !== "undefined" ? window : this);
