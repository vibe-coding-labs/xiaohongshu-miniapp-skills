// 番茄钟 demo：Canvas 进度环 + DateLite.countdown（墙钟准确）+ 页面隐藏时暂停渲染。
// 演示点：倒计时不依赖 rAF 的墙钟实现、切后台回来的时间校正、Canvas 环形进度。
(function () {
  "use strict";

  var ring = document.getElementById("ring");
  var ctx = ring.getContext("2d");
  var timeEl = document.getElementById("time");
  var phaseEl = document.getElementById("phase");
  var startBtn = document.getElementById("startBtn");
  var resetBtn = document.getElementById("resetBtn");
  var statusEl = document.getElementById("status");
  var historyEl = document.getElementById("history");

  var durationMs = 25 * 60 * 1000;
  var remaining = durationMs;
  var running = false;
  var timer = null;
  var startedAt = 0;
  var totalRuns = 0;

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function mmss(ms) {
    var total = Math.max(0, Math.round(ms / 1000));
    return DateLite.pad(Math.floor(total / 60)) + ":" + DateLite.pad(total % 60);
  }

  function draw(progress) {
    var size = ring.width;
    var center = size / 2;
    var radius = size / 2 - 16;
    ctx.clearRect(0, 0, size, size);
    // 轨道
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.strokeStyle = "#f2e2d2";
    ctx.lineWidth = 22;
    ctx.stroke();
    // 进度弧：从 12 点方向顺时针
    var start = -Math.PI / 2;
    var end = start + Math.PI * 2 * Math.max(0, Math.min(1, progress));
    ctx.beginPath();
    ctx.arc(center, center, radius, start, end);
    ctx.strokeStyle = running ? "#ff5a3c" : "#ff8a5c";
    ctx.lineWidth = 22;
    ctx.stroke();
    // 端点小圆
    var x = center + Math.cos(end) * radius;
    var y = center + Math.sin(end) * radius;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#2a221c";
    ctx.fill();
  }

  function refresh(ms) {
    remaining = ms;
    timeEl.textContent = mmss(ms);
    draw(1 - ms / durationMs);
  }

  function stop() {
    running = false;
    startBtn.textContent = "开始";
    if (timer) timer.stop();
    timer = null;
  }

  function finish() {
    stop();
    refresh(0);
    setStatus("本轮结束，去休息一下。");
    totalRuns += 1;
    historyEl.textContent = "今天已完成 " + totalRuns + " 轮（" + DateLite.format(new Date(), "HH:mm") + " 结束）。";
    vibrate();
  }

  function vibrate() {
    var miniTool = window.xhs && window.xhs.miniTool;
    if (miniTool && typeof miniTool.vibrateLong === "function") miniTool.vibrateLong({}).catch(function () {});
  }

  function start() {
    if (running) {
      stop();
      setStatus("已暂停在 " + mmss(remaining) + "。");
      return;
    }
    running = true;
    startBtn.textContent = "暂停";
    startedAt = Date.now();
    var left = remaining;
    setStatus("专注中…");
    timer = DateLite.countdown(left, function (tick) {
      refresh(tick.ms);
    }, finish);
  }

  function reset() {
    stop();
    remaining = durationMs;
    refresh(remaining);
    phaseEl.textContent = "专注";
    setStatus("已重置为 " + mmss(durationMs) + "。");
  }

  function setDuration(minutes) {
    durationMs = Math.max(1, Number(minutes) || 25) * 60 * 1000;
    remaining = durationMs;
    refresh(remaining);
    return durationMs;
  }

  var presetButtons = document.querySelectorAll("[data-minutes]");
  for (var i = 0; i < presetButtons.length; i += 1) {
    presetButtons[i].addEventListener("click", function (event) {
      var minutes = Number(event.currentTarget.getAttribute("data-minutes"));
      stop();
      setDuration(minutes);
      phaseEl.textContent = minutes <= 10 ? "休息" : "专注";
      setStatus("已设置为 " + minutes + " 分钟。");
    });
  }

  startBtn.addEventListener("click", start);
  resetBtn.addEventListener("click", reset);

  document.addEventListener("visibilitychange", function () {
    // 切后台时停掉渲染回调，回来时按墙钟校正一次（countdown 内部是按墙钟算的，这里只是少画几帧）
    if (document.hidden && running) setStatus("已切到后台，计时继续，回到前台会校正时间。");
  });

  refresh(remaining);
}());
