// 倒计时（场景 countdown）：由 new-demo.mjs 生成。
// 生成器会把 xhs-minitool/countdown 替换为项目专属的存储命名空间。
// 倒计时：DateLite.countdown 走墙钟（切后台 rAF 停了也不乱），结束时震动 + 明确提示。
(function () {
  "use strict";

  var PLATFORM = window.XhsPlatform;
  var MIN_CLIENT = 9460;
  var SAVE_METHODS = ["setStorage", "getStorage"];
  var STORAGE_KEY = "xhs-minitool/countdown/countdown";

  var timeEl = document.getElementById("time");
  var hintEl = document.getElementById("hint");
  var metaEl = document.getElementById("meta");
  var secondsInput = document.getElementById("secondsInput");
  var setBtn = document.getElementById("setBtn");
  var mainBtn = document.getElementById("mainBtn");
  var resetBtn = document.getElementById("resetBtn");
  var presetButtons = [
    document.getElementById("preset60"),
    document.getElementById("preset180"),
    document.getElementById("preset300")
  ];

  var totalSeconds = 180;
  var remainingMs = totalSeconds * 1000;
  var running = false;
  var handle = null;
  var keepScreen = null;

  function setMeta(text) {
    metaEl.textContent = text;
  }

  function format(ms) {
    var seconds = Math.max(0, Math.ceil(ms / 1000));
    var minutes = Math.floor(seconds / 60);
    var rest = seconds % 60;
    return (window.DateLite ? window.DateLite.pad(minutes) : String(minutes).padStart(2, "0")) + ":" +
      (window.DateLite ? window.DateLite.pad(rest) : String(rest).padStart(2, "0"));
  }

  function renderRemaining(ms) {
    timeEl.textContent = format(ms);
    if (ms > 0) timeEl.classList.remove("over");
    hintEl.textContent = running ? "倒计时进行中，切后台也会按真实时间继续" : "选一个常用时长，或自己输入秒数";
  }

  function markPresets(seconds) {
    for (var i = 0; i < presetButtons.length; i += 1) {
      var on = Number(presetButtons[i].getAttribute("data-seconds")) === seconds;
      presetButtons[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  function setDuration(seconds, sourceLabel) {
    if (running) {
      setMeta("先点「暂停」或「重置」再改时长");
      return;
    }
    seconds = Math.max(1, Math.min(86400, Math.floor(Number(seconds) || 0)));
    totalSeconds = seconds;
    remainingMs = seconds * 1000;
    markPresets(seconds);
    renderRemaining(remainingMs);
    setMeta(sourceLabel ? "已设定 " + sourceLabel : "已设定 " + seconds + " 秒");
    save();
  }

  function platformStorage() {
    if (!PLATFORM || typeof PLATFORM.getMiniToolForClient !== "function") return Promise.resolve(null);
    return PLATFORM.getMiniToolForClient(MIN_CLIENT, SAVE_METHODS);
  }

  function save() {
    return platformStorage().then(function (miniTool) {
      if (!miniTool) {
        return "当前客户端不支持平台 Storage，设定值仅本次会话内有效";
      }
      return miniTool.setStorage({ key: STORAGE_KEY, data: String(totalSeconds) }).then(function () {
        return "设定已保存到平台 Storage";
      }, function (err) {
        return "保存失败，设定值仅本次会话内有效（" + (err && err.errMsg ? err.errMsg : "未知错误") + "）";
      });
    }).then(setMeta);
  }

  function load() {
    return platformStorage().then(function (miniTool) {
      if (!miniTool) return null;
      return miniTool.getStorage({ key: STORAGE_KEY }).then(function (res) {
        return res && res.data ? res.data : null;
      }, function () {
        return null;
      });
    }).then(function (raw) {
      var value = Number(raw);
      if (isFinite(value) && value >= 1 && value <= 86400) {
        totalSeconds = Math.floor(value);
        remainingMs = totalSeconds * 1000;
      }
      markPresets(totalSeconds);
      renderRemaining(remainingMs);
    });
  }

  function vibrate(which) {
    if (!PLATFORM || typeof PLATFORM.getMiniToolForClient !== "function") return;
    PLATFORM.getMiniToolForClient(9500, [which]).then(function (miniTool) {
      if (miniTool) miniTool[which]();
    });
  }

  function start() {
    if (running) {
      stop("已暂停，剩 " + format(remainingMs));
      return;
    }
    if (!window.DateLite || typeof window.DateLite.countdown !== "function") {
      setMeta("缺少 date-lite 计时库，无法倒计时");
      return;
    }
    running = true;
    mainBtn.textContent = "暂停";
    keepAwake(true);
    handle = window.DateLite.countdown(remainingMs, function (tick) {
      remainingMs = tick.ms;
      timeEl.textContent = tick.text;
    }, function () {
      running = false;
      mainBtn.textContent = "开始倒计时";
      remainingMs = 0;
      timeEl.textContent = "00:00";
      timeEl.classList.add("over");
      hintEl.textContent = "时间到！";
      setMeta("倒计时结束，已震动提醒");
      keepAwake(false);
      vibrate("vibrateLong");
    });
  }

  function stop(label) {
    running = false;
    mainBtn.textContent = "开始倒计时";
    if (handle) {
      handle.stop();
      handle = null;
    }
    if (label) setMeta(label);
    keepAwake(false);
    renderRemaining(remainingMs);
  }

  function keepAwake(on) {
    if (!PLATFORM || typeof PLATFORM.getMiniToolForClient !== "function") return;
    PLATFORM.getMiniToolForClient(9550, ["setKeepScreenOn"]).then(function (miniTool) {
      if (!miniTool) return;
      if (on) miniTool.setKeepScreenOn({ keepScreenOn: true });
      else if (keepScreen) miniTool.setKeepScreenOn({ keepScreenOn: false });
      keepScreen = on ? miniTool : null;
    });
  }

  mainBtn.addEventListener("click", start);
  resetBtn.addEventListener("click", function () {
    stop();
    remainingMs = totalSeconds * 1000;
    renderRemaining(remainingMs);
    setMeta("已重置到 " + format(remainingMs));
  });
  setBtn.addEventListener("click", function () {
    var value = Number(String(secondsInput.value || "").trim());
    if (!isFinite(value) || value < 1) {
      setMeta("输入 1 到 86400 之间的整数秒数");
      return;
    }
    secondsInput.value = "";
    setDuration(value, value + " 秒");
  });
  for (var i = 0; i < presetButtons.length; i += 1) {
    (function (button) {
      button.addEventListener("click", function () {
        var seconds = Number(button.getAttribute("data-seconds"));
        setDuration(seconds, button.textContent);
      });
    }(presetButtons[i]));
  }

  markPresets(totalSeconds);
  renderRemaining(remainingMs);
  load().then(function () {
    if (totalSeconds !== 180) setMeta("已从平台 Storage 恢复设定：" + totalSeconds + " 秒");
  });
}());
