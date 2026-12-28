// 抽奖（场景 lucky-draw）：由 new-demo.mjs 生成。
// 生成器会把 xhs-minitool/lucky-draw 替换为项目专属的存储命名空间。
// 抽奖：Canvas 画转盘，Anim.tween 缓动旋转，StorageLite 记住候选与最近结果。
(function () {
  "use strict";

  var PLATFORM = window.XhsPlatform;
  var MIN_CLIENT = 9420;
  var RESULT_METHODS = ["setStorage", "getStorage"];
  var STORAGE_KEY = "xhs-minitool/lucky-draw/lucky-draw";
  var DEFAULT_ITEMS = ["火锅", "烧烤", "日料", "面条", "轻食", "随便"];
  var COLORS = ["#ff6b4a", "#ffb03a", "#ffd860", "#5cc2a6", "#4aa3ff", "#b07cff"];
  // 测试里 __MINITOOL_DEMO_TUNING__ 会把甩盘时长缩短，真机用 3.2 秒
  var TUNING = window.__MINITOOL_DEMO_TUNING__ || {};
  var SPIN_MS = TUNING.spinMs || 3200;

  var canvas = document.getElementById("wheel");
  var ctx = canvas.getContext("2d");
  var resultEl = document.getElementById("result");
  var metaEl = document.getElementById("meta");
  var candidatesEl = document.getElementById("candidates");
  var addInput = document.getElementById("addInput");
  var addBtn = document.getElementById("addBtn");
  var mainBtn = document.getElementById("mainBtn");
  var resetBtn = document.getElementById("resetBtn");

  var items = DEFAULT_ITEMS.slice();
  var angle = 0;
  var spinning = false;
  var lastResult = "";

  function drawWheel() {
    var size = canvas.width;
    var radius = size / 2;
    var slice = (Math.PI * 2) / items.length;
    ctx.clearRect(0, 0, size, size);
    for (var i = 0; i < items.length; i += 1) {
      var from = angle + i * slice;
      ctx.beginPath();
      ctx.moveTo(radius, radius);
      ctx.arc(radius, radius, radius - 8, from, from + slice);
      ctx.closePath();
      ctx.fillStyle = COLORS[i % COLORS.length];
      ctx.fill();
    }
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(radius, radius, radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a2018";
    ctx.font = "bold " + Math.round(size * 0.07) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("抽", radius, radius);
  }

  function renderCandidates() {
    candidatesEl.textContent = "候选（" + items.length + "）：" + items.join(" · ") + (lastResult ? " ｜ 上次：" + lastResult : "");
  }

  function persist() {
    // 只负责写平台 Storage；报错/成功文案交给调用方（setStatus/setMeta），避免覆盖结果展示
    if (!PLATFORM || typeof PLATFORM.getMiniToolForClient !== "function") {
      return Promise.resolve("候选与结果仅本次会话内有效（平台 Storage 不可用）");
    }
    return PLATFORM.getMiniToolForClient(MIN_CLIENT, RESULT_METHODS).then(function (miniTool) {
      if (!miniTool) {
        return "候选与结果仅本次会话内有效（客户端低于 9.42）";
      }
      var data = JSON.stringify({ items: items, last: lastResult });
      return miniTool.setStorage({ key: STORAGE_KEY, data: data }).then(function () {
        return "候选与结果已保存到平台 Storage";
      }, function (err) {
        return "保存失败，仅本次会话内有效（" + (err && err.errMsg ? err.errMsg : "未知错误") + "）";
      });
    });
  }

  function restore() {
    if (!PLATFORM || typeof PLATFORM.getMiniToolForClient !== "function") return Promise.resolve();
    return PLATFORM.getMiniToolForClient(MIN_CLIENT, RESULT_METHODS).then(function (miniTool) {
      if (!miniTool) return;
      return miniTool.getStorage({ key: STORAGE_KEY }).then(function (res) {
        var raw = res && res.data;
        if (!raw) return;
        var saved = JSON.parse(raw);
        if (Array.isArray(saved.items) && saved.items.length >= 2) items = saved.items;
        if (typeof saved.last === "string") lastResult = saved.last;
      }, function () {
        // 读失败按首次使用处理
      });
    }).then(function () {
      drawWheel();
      renderCandidates();
    }, function () {
      drawWheel();
      renderCandidates();
    });
  }

  function spin() {
    if (spinning) return;
    if (items.length < 2) {
      resultEl.textContent = "至少需要两个候选才能抽奖";
      return;
    }
    spinning = true;
    mainBtn.disabled = true;
    // 先把指针先落在随机一格上，再转两整圈做减速
    var slice = (Math.PI * 2) / items.length;
    var targetIndex = Math.floor(Math.random() * items.length);
    var start = angle;
    var finalAngle = angle + Math.PI * 4 + (Math.PI * 1.5 - (targetIndex + 0.5) * slice);
    lastResult = items[targetIndex];
    resultEl.textContent = "转动中…";
    if (window.Anim && typeof window.Anim.tween === "function") {
      window.Anim.tween({
        from: start,
        to: finalAngle,
        duration: SPIN_MS,
        easing: "easeOutCubic",
        onUpdate: function (value) {
          angle = value;
          drawWheel();
        },
        onDone: finish
      });
    } else {
      angle = finalAngle;
      drawWheel();
      finish();
    }
  }

  function finish() {
    spinning = false;
    mainBtn.disabled = false;
    resultEl.textContent = "抽到了：" + lastResult;
    renderCandidates();
    persist().then(setStatus);
    if (PLATFORM && typeof PLATFORM.getMiniToolForClient === "function") {
      PLATFORM.getMiniToolForClient(9500, ["vibrateLong"]).then(function (miniTool) {
        if (miniTool) miniTool.vibrateLong();
      });
    }
  }

  function setStatus(text) {
    if (!text) return;
    var status = document.getElementById("status");
    if (status) status.textContent = text;
    setMeta(text);
  }

  function setMeta(text) {
    if (metaEl) metaEl.textContent = text;
  }

  function addCandidate() {
    var value = String(addInput.value || "").trim();
    if (!value) {
      setStatus("先输入候选名称");
      return;
    }
    if (items.length >= 8) {
      setStatus("最多 8 个候选，先重置一批");
      return;
    }
    if (items.indexOf(value) !== -1) {
      setStatus("「" + value + "」已经在候选里了");
      return;
    }
    items.push(value);
    addInput.value = "";
    drawWheel();
    renderCandidates();
    persist().then(setStatus);
  }

  addBtn.addEventListener("click", addCandidate);
  addInput.addEventListener("keydown", function (event) {
    if (event && event.key === "Enter") addCandidate();
  });
  mainBtn.addEventListener("click", spin);
  resetBtn.addEventListener("click", function () {
    items = DEFAULT_ITEMS.slice();
    lastResult = "";
    drawWheel();
    renderCandidates();
    resultEl.textContent = "候选准备好了就开抽";
    persist().then(setStatus);
  });

  drawWheel();
  renderCandidates();
  restore().then(function () {
    if (lastResult) resultEl.textContent = "上次抽到：" + lastResult;
  });
}());
