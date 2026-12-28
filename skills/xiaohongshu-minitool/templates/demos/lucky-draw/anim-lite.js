/**
 * anim-lite —— 零依赖的 requestAnimationFrame 补间库（约 3 KiB）。
 *
 * 为什么不用 GSAP / anime.js：
 *   GSAP 完整包 70+ KiB，anime.js v4 约 17 KiB（还要 ESM），而小工具里 90% 的需求
 *   只是「一个数从 A 平滑到 B」「每帧跑一次」；平台还禁外部 CDN，只能整包打进 ZIP。
 *   这里只实现 tween / loop / 常用缓动，Chrome 61 直接可用，无 Promise 依赖。
 *
 * 用法：
 *   Anim.tween({ from: 0, to: 1, duration: 400, easing: 'easeOutCubic',
 *                onUpdate: function (v) { bar.style.width = v * 100 + '%' } })
 *   var loop = Anim.loop(function (dtMs) { draw(dtMs) })   // 返回 { cancel }
 *   Anim.easing.easeOutBack(0.4)
 *
 * 注意：Node 冒烟测试环境里没有 rAF，会自动退化成 setTimeout(16)。
 */
(function (global) {
  'use strict';

  var raf = typeof global.requestAnimationFrame === 'function'
    ? function (cb) { return global.requestAnimationFrame(cb); }
    : function (cb) { return global.setTimeout(function () { cb(global.Date.now()); }, 16); };
  var caf = typeof global.cancelAnimationFrame === 'function'
    ? function (id) { global.cancelAnimationFrame(id); }
    : function (id) { global.clearTimeout(id); };

  function clamp01(value) {
    return value < 0 ? 0 : (value > 1 ? 1 : value);
  }

  // 缓动函数都接受 0..1，返回 0..1（可越界，如 easeOutBack 会过冲）。
  var easing = {
    linear: function (t) { return t; },
    easeInQuad: function (t) { return t * t; },
    easeOutQuad: function (t) { return t * (2 - t); },
    easeInOutQuad: function (t) {
      return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
    },
    easeOutCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    easeInOutCubic: function (t) {
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    },
    easeOutBack: function (t) {
      var c = 1.70158;
      return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
    }
  };

  /**
   * 补间。options:
   *   from/to      数值起止（默认 0 → 1）
   *   duration     毫秒（默认 300，最小 1）
   *   delay        延迟毫秒（默认 0）
   *   easing       字符串（见 easing 表）或函数
   *   loop         是否无限循环（默认 false，每轮 duration 后循环）
   *   onUpdate(v, progress)  每帧回调
   *   onDone()     正常结束回调（cancel 后不触发）
   * 返回 { cancel(), finish() }。
   */
  function tween(options) {
    var opts = options || {};
    var from = typeof opts.from === 'number' ? opts.from : 0;
    var to = typeof opts.to === 'number' ? opts.to : 1;
    var duration = Math.max(1, Number(opts.duration) || 300);
    var delay = Math.max(0, Number(opts.delay) || 0);
    var ease = typeof opts.easing === 'function'
      ? opts.easing
      : (easing[opts.easing] || easing.easeOutCubic);
    var loop = !!opts.loop;
    var started = false;
    var startAt = 0;
    var handle = null;
    var canceled = false;

    function step(now) {
      if (canceled) return;
      if (!started) {
        started = true;
        startAt = now + delay;
      }
      if (now < startAt) {
        handle = raf(step);
        return;
      }
      var progress = clamp01((now - startAt) / duration);
      var value = from + (to - from) * ease(progress);
      if (typeof opts.onUpdate === 'function') opts.onUpdate(value, progress);
      if (progress < 1) {
        handle = raf(step);
        return;
      }
      if (loop) {
        startAt = now;
        handle = raf(step);
        return;
      }
      if (typeof opts.onDone === 'function') opts.onDone();
    }

    handle = raf(step);

    return {
      cancel: function () {
        canceled = true;
        if (handle !== null) caf(handle);
      },
      finish: function () {
        if (canceled) return;
        canceled = true;
        if (handle !== null) caf(handle);
        if (typeof opts.onUpdate === 'function') opts.onUpdate(to, 1);
        if (typeof opts.onDone === 'function') opts.onDone();
      }
    };
  }

  /**
   * 每帧循环。callback(deltaMs, now) 返回 false 可主动停止。
   * delta 上限压到 100ms，避免切后台回来一次性跳动。
   */
  function loop(callback) {
    var running = true;
    var last = null;
    var handle = null;

    function step(now) {
      if (!running) return;
      if (last === null) last = now;
      var delta = now - last;
      if (delta > 100) delta = 100;
      last = now;
      if (callback(delta, now) === false) {
        running = false;
        return;
      }
      handle = raf(step);
    }

    handle = raf(step);
    return {
      cancel: function () {
        running = false;
        if (handle !== null) caf(handle);
      }
    };
  }

  /**
   * 串行补间：依次执行若干 tween 配置（共享一段总时长之外互不影响），
   * 上一个 onDone 后启动下一个。返回 { cancel }。
   */
  function sequence(list, onDone) {
    var queue = (list || []).slice();
    var current = null;
    var canceled = false;

    function next() {
      if (canceled || !queue.length) {
        if (!canceled && typeof onDone === 'function') onDone();
        return;
      }
      var spec = queue.shift();
      var userDone = spec && spec.onDone;
      current = tween(Object.assign({}, spec, {
        onDone: function () {
          if (typeof userDone === 'function') userDone();
          next();
        }
      }));
    }

    next();
    return {
      cancel: function () {
        canceled = true;
        if (current) current.cancel();
      }
    };
  }

  global.Anim = {
    tween: tween,
    loop: loop,
    sequence: sequence,
    easing: easing,
    clamp01: clamp01
  };
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this)));
