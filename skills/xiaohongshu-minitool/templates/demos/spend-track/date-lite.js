/**
 * date-lite —— 零依赖的日期格式化 / 相对时间 / 倒计时工具（约 4 KiB）。
 *
 * 为什么不用 dayjs / date-fns：
 *   dayjs 2 KiB + 中文 locale 插件，date-fns 只能按函数摇树、每个函数都要 import；
 *   小工具要的只是「今天几号星期几」「3 分钟前」「倒计时 02:03」，而且要能整包放进
 *   ZIP 里离线运行。这里用原生 Date，不解析任意格式字符串（避免时区陷阱）。
 *
 * 用法：
 *   DateLite.format(new Date(), 'YYYY-MM-DD HH:mm:ss')  // 2026-12-27 09:30:00
 *   DateLite.format(new Date(), 'MM月DD日 E')            // 12月27日 周六
 *   DateLite.fromNow(Date.now() - 3600e3)                // 1 小时前
 *   DateLite.countdown(90e3, fn)                        // 回调 { days, hours, minutes, seconds, text }
 *   DateLite.pad(7)                                      // '07'
 */
(function (global) {
  'use strict';

  var WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

  function pad(value) {
    return value < 10 ? '0' + value : String(value);
  }

  function toDate(input) {
    if (input instanceof global.Date) return input;
    if (typeof input === 'number' || typeof input === 'string') {
      var d = new global.Date(input);
      return isNaN(d.getTime()) ? new global.Date() : d;
    }
    return new global.Date();
  }

  /**
   * 支持的占位符：
   *   YYYY 年 / MM 月 / DD 日 / HH 时 / mm 分 / ss 秒 / SSS 毫秒
   *   W 星期（中文「六」）/ E 星期（「周六」）/ A 上下午（上午/下午）
   */
  function format(input, pattern) {
    var d = toDate(input);
    var p = pattern || 'YYYY-MM-DD HH:mm:ss';
    return p
      .replace(/YYYY/g, String(d.getFullYear()))
      .replace(/SSS/g, ('00' + d.getMilliseconds()).slice(-3))
      .replace(/MM/g, pad(d.getMonth() + 1))
      .replace(/DD/g, pad(d.getDate()))
      .replace(/HH/g, pad(d.getHours()))
      .replace(/mm/g, pad(d.getMinutes()))
      .replace(/ss/g, pad(d.getSeconds()))
      .replace(/E/g, '周' + WEEKDAYS[d.getDay()])
      .replace(/W/g, WEEKDAYS[d.getDay()])
      .replace(/A/g, d.getHours() < 12 ? '上午' : '下午');
  }

  /** 距 now 的近似中文表达：刚刚 / N 分钟前 / N 小时前 / N 天前 / 具体日期。 */
  function fromNow(input, now) {
    var d = toDate(input);
    var base = now === undefined ? Date.now() : toDate(now).getTime();
    var diff = base - d.getTime();
    var abs = Math.abs(diff);
    var future = diff < 0;
    var prefix = future ? '后' : '前';

    if (abs < 45e3) return '刚刚';
    if (abs < 60 * 60e3) return Math.round(abs / 60e3) + ' 分钟' + prefix;
    if (abs < 24 * 60 * 60e3) return Math.round(abs / (60 * 60e3)) + ' 小时' + prefix;
    if (abs < 7 * 24 * 60 * 60e3) return Math.round(abs / (24 * 60 * 60e3)) + ' 天' + prefix;
    var sameYear = d.getFullYear() === new global.Date(base).getFullYear();
    return format(d, sameYear ? 'M月D日' : 'YYYY年M月D日');
  }

  /**
   * 倒计时。remainingMs 毫秒，每 200ms 回调一次，归零时额外回调一次 done 状态。
   * 返回 { stop() }。页面切后台时 rAF 会停，这里用 setInterval 保证墙钟准确。
   */
  function countdown(remainingMs, onTick, onDone) {
    var endAt = Date.now() + Math.max(0, Number(remainingMs) || 0);
    var stopped = false;
    var finished = false;

    function emit() {
      var left = Math.max(0, endAt - Date.now());
      var days = Math.floor(left / 86400e3);
      var hours = Math.floor((left % 86400e3) / 3600e3);
      var minutes = Math.floor((left % 3600e3) / 60e3);
      var seconds = Math.floor((left % 60e3) / 1000);
      var text = days > 0
        ? days + ' 天 ' + pad(hours) + ':' + pad(minutes) + ':' + pad(seconds)
        : pad(hours + days * 24) + ':' + pad(minutes) + ':' + pad(seconds);
      if (typeof onTick === 'function') {
        onTick({ days: days, hours: hours, minutes: minutes, seconds: seconds, ms: left, text: text });
      }
      if (left === 0 && !finished) {
        finished = true;
        clearInterval(timer);
        if (typeof onDone === 'function') onDone();
      }
    }

    var timer = global.setInterval(function () {
      if (!stopped) emit();
    }, 200);
    emit();

    return {
      stop: function () {
        stopped = true;
        clearInterval(timer);
      }
    };
  }

  /** 当天 0 点的 Date（用于「今天/昨天」比较与日切榜单）。 */
  function startOfDay(input) {
    var d = toDate(input);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  /** 两个日期相差的整天数（按本地日历天，不是 24h）。 */
  function dayDiff(a, b) {
    var ms = startOfDay(a).getTime() - startOfDay(b).getTime();
    return Math.round(ms / 86400e3);
  }

  global.DateLite = {
    format: format,
    fromNow: fromNow,
    countdown: countdown,
    startOfDay: startOfDay,
    dayDiff: dayDiff,
    pad: pad,
    WEEKDAYS: WEEKDAYS
  };
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this)));
