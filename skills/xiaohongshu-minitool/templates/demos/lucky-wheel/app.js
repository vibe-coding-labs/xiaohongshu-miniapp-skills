// 抽奖轮盘 demo：Canvas 画盘 + anim-lite 缓动旋转 + 平台 Storage 记录结果。
// 演示点：动画库、Canvas 文字排版、Storage 持久化（低版本明确降级，不退回浏览器存储）。
(function () {
  "use strict";

  var DEFAULT_OPTIONS = ["火锅", "烧烤", "日料", "麻辣烫", "米线", "炒菜", "沙拉", "随便"];
  var PALETTE = ["#ff4d3f", "#ff8a3d", "#ffc53d", "#6dbf4b", "#3db2d9", "#8a6cf0", "#ef6c9f", "#f2637b"];
  var STORAGE_KEY = "demos/lucky-wheel/history";

  var canvas = document.getElementById("wheel");
  var ctx = canvas.getContext("2d");
  var spinBtn = document.getElementById("spinBtn");
  var saveBtn = document.getElementById("saveBtn");
  var addBtn = document.getElementById("addBtn");
  var addInput = document.getElementById("addInput");
  var resultEl = document.getElementById("result");
  var prizeListEl = document.getElementById("prizeList");

  var options = DEFAULT_OPTIONS.slice();
  var angle = 0;        // 当前旋转弧度
  var spinning = false;
  var lastPick = null;
  // 测试/演示用的时长开关：仅当宿主显式注入 __MINITOOL_DEMO_TUNING__ 时缩短旋转，
  // 线上容器里这个全局不存在，始终是 2600ms。
  var SPIN_MS = (window.__MINITOOL_DEMO_TUNING__ && window.__MINITOOL_DEMO_TUNING__.spinMs) || 2600;

  function setResult(main, sub) {
    resultEl.textContent = main;
    if (sub) {
      var small = document.createElement("small");
      small.textContent = sub;
      resultEl.appendChild(small);
    }
  }

  function renderPrizes() {
    prizeListEl.textContent = "当前候选：" + options.join(" / ");
  }

  function draw() {
    var size = canvas.width;
    var radius = size / 2 - 8;
    var center = size / 2;
    var slice = (Math.PI * 2) / options.length;
    ctx.clearRect(0, 0, size, size);

    for (var i = 0; i < options.length; i += 1) {
      var start = angle + i * slice;
      ctx.beginPath();
      ctx.moveTo(center, center);
      ctx.arc(center, center, radius, start, start + slice);
      ctx.closePath();
      ctx.fillStyle = PALETTE[i % PALETTE.length];
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.stroke();

      // 扇形中线上的文字，旋转到可读角度
      ctx.save();
      ctx.translate(center, center);
      ctx.rotate(start + slice / 2);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 30px sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";

      ctx.fillText(options[i], radius - 24, 0);
      ctx.restore();
    }

    // 中心圆 + 指针
    ctx.beginPath();
    ctx.arc(center, center, 46, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(center, center - 66);
    ctx.lineTo(center - 20, center - 18);
    ctx.lineTo(center + 20, center - 18);
    ctx.closePath();
    ctx.fillStyle = "#2a1a14";
    ctx.fill();
  }

  function pick() {
    var slice = (Math.PI * 2) / options.length;
    // 指针固定在正上方（-90°）。当前角度下所选扇区中线要转到 -90°。
    var targetIndex = Math.floor(Math.random() * options.length);
    var mid = targetIndex * slice + slice / 2;
    var target = -Math.PI / 2 - mid;
    // 加 4~6 圈并让角度单调递增，视觉上一直是正转
    var turns = 4 + Math.floor(Math.random() * 3);
    var current = angle % (Math.PI * 2);
    var delta = ((target - current) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) + turns * Math.PI * 2;
    return { index: targetIndex, to: angle + delta };
  }

  function spin() {
    if (spinning) return;
    if (options.length < 2) {
      setResult("至少需要两个候选才能抽");
      return;
    }
    spinning = true;
    spinBtn.disabled = true;
    saveBtn.disabled = true;
    var plan = pick();
    setResult("转动中…");

    var start = angle;
    Anim.tween({
      from: start,
      to: plan.to,
      duration: SPIN_MS,
      easing: "easeOutCubic",
      onUpdate: function (value) {
        angle = value;
        draw();
      },
      onDone: function () {
        spinning = false;
        spinBtn.disabled = false;
        saveBtn.disabled = false;
        lastPick = options[plan.index];
        setResult("今天就吃：" + lastPick, "点「保存结果」可以记一笔");
        vibrate();
      }
    });
  }

  function vibrate() {
    var miniTool = window.xhs && window.xhs.miniTool;
    if (miniTool && typeof miniTool.vibrateShort === "function") {
      miniTool.vibrateShort({ type: "medium" }).catch(function () {});
    }
  }

  function save() {
    if (!lastPick) {
      setResult("先抽一次再保存");
      return;
    }
    StorageLite.get(STORAGE_KEY, []).then(function (res) {
      var list = Array.isArray(res.value) ? res.value : [];
      list.push({ at: DateLiteOrNow(), text: lastPick });
      if (list.length > 20) list = list.slice(-20);
      return StorageLite.set(STORAGE_KEY, list);
    }).then(function (r) {
      if (r.ok) {
        setResult("已保存：" + lastPick, "这条记录已写入小工具 Storage");
      } else {
        setResult("已记录（仅本次会话）：" + lastPick, "平台 Storage 不可用：" + r.message);
      }
    }).catch(function (error) {
      setResult("保存失败：" + (error && error.message || error));
    });
  }

  function DateLiteOrNow() {
    if (window.DateLite && window.DateLite.format) return DateLite.format(new Date(), "YYYY-MM-DD HH:mm");
    return new Date().toISOString();
  }

  function addOption() {
    var text = String(addInput.value || "").trim();
    if (!text) return;
    if (options.indexOf(text) !== -1) {
      setResult("已经有「" + text + "」了");
      addInput.value = "";
      return;
    }
    options.push(text);
    addInput.value = "";
    renderPrizes();
    draw();
  }

  spinBtn.addEventListener("click", spin);
  saveBtn.addEventListener("click", save);
  addBtn.addEventListener("click", addOption);
  addInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") addOption();
  });

  renderPrizes();
  draw();
  saveBtn.disabled = true;
}());
