// 记分板（场景 scoreboard）：由 new-demo.mjs 生成。
// 生成器会把 xhs-minitool/scoreboard 替换为项目专属的存储命名空间。
// 记分板：A/B 双方加减分，比分存进平台 Storage，一键重开。
(function () {
  "use strict";

  var PLATFORM = window.XhsPlatform;
  var MIN_CLIENT = 9460;
  var STORAGE_METHODS = ["setStorage", "getStorage"];
  var STORAGE_KEY = "xhs-minitool/scoreboard/scoreboard";

  var scoreAEl = document.getElementById("scoreA");
  var scoreBEl = document.getElementById("scoreB");
  var metaEl = document.getElementById("meta");
  var mainBtn = document.getElementById("mainBtn");
  var resetBtn = document.getElementById("resetBtn");
  var aPlus = document.getElementById("aPlus");
  var aMinus = document.getElementById("aMinus");
  var bPlus = document.getElementById("bPlus");
  var bMinus = document.getElementById("bMinus");

  var scores = [0, 0];

  function setMeta(text) {
    metaEl.textContent = text;
  }

  function render() {
    scoreAEl.textContent = String(scores[0]);
    scoreBEl.textContent = String(scores[1]);
  }

  function platformStorage() {
    if (!PLATFORM || typeof PLATFORM.getMiniToolForClient !== "function") return Promise.resolve(null);
    return PLATFORM.getMiniToolForClient(MIN_CLIENT, STORAGE_METHODS);
  }

  function save(quiet) {
    return platformStorage().then(function (miniTool) {
      if (!miniTool) {
        return quiet ? "" : "当前客户端不支持平台 Storage，比分仅本次会话内有效";
      }
      return miniTool.setStorage({ key: STORAGE_KEY, data: JSON.stringify(scores) }).then(function () {
        return quiet ? "" : "比分已保存到平台 Storage（A 方 " + scores[0] + " : " + scores[1] + " B 方）";
      }, function (err) {
        return quiet ? "" : "保存失败，比分仅本次会话内有效（" + (err && err.errMsg ? err.errMsg : "未知错误") + "）";
      });
    }).then(function (text) {
      if (text) setMeta(text);
    });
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
      if (!raw) return;
      var list = [];
      try {
        list = JSON.parse(raw);
      } catch (e) {
        return;
      }
      if (!Array.isArray(list)) return;
      scores = [Number(list[0]) || 0, Number(list[1]) || 0];
      render();
      setMeta("已从平台 Storage 恢复比分");
    });
  }

  function bump(which, step, quiet) {
    scores[which] = Math.max(0, scores[which] + step);
    render();
    save(quiet);
    if (PLATFORM && typeof PLATFORM.getMiniToolForClient === "function") {
      PLATFORM.getMiniToolForClient(9500, ["vibrateShort"]).then(function (miniTool) {
        if (miniTool) miniTool.vibrateShort();
      });
    }
  }

  mainBtn.addEventListener("click", function () {
    bump(0, 1);
  });
  aPlus.addEventListener("click", function () { bump(0, 1, true); });
  aMinus.addEventListener("click", function () { bump(0, -1, true); });
  bPlus.addEventListener("click", function () { bump(1, 1, true); });
  bMinus.addEventListener("click", function () { bump(1, -1, true); });
  resetBtn.addEventListener("click", function () {
    scores = [0, 0];
    render();
    save();
    setMeta("已重开一局：0 : 0");
  });

  render();
  load();
}());
