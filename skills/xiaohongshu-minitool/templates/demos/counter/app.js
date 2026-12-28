// 计数器（场景 counter）：由 new-demo.mjs 生成。
// 生成器会把 xhs-minitool/counter 替换为项目专属的存储命名空间。
// 计数器：点一下加一，数字存进平台 Storage；低版本/无平台时只在本会话有效并明确说明。
// 三件套守卫（SDK 在 → 客户端版本达标 → 方法存在）由 XhsPlatform.getMiniToolForClient 一次做全。
(function () {
  "use strict";

  var PLATFORM = window.XhsPlatform;
  var MIN_CLIENT = 9460;
  var STORAGE_METHODS = ["setStorage", "getStorage"];
  var STORAGE_KEY = "xhs-minitool/counter/count";

  var countEl = document.getElementById("count");
  var hintEl = document.getElementById("hint");
  var metaEl = document.getElementById("meta");
  var mainBtn = document.getElementById("mainBtn");
  var minusBtn = document.getElementById("minusBtn");
  var resetBtn = document.getElementById("resetBtn");

  var count = 0;
  var persisted = false;

  function setMeta(text) {
    metaEl.textContent = text;
  }

  function render() {
    countEl.textContent = String(count);
    hintEl.textContent = persisted ? "已保存到平台 Storage，重进小工具还在" : "仅本次会话有效（当前客户端不支持持久化）";
  }

  // 守卫：拿不到平台能力就返回 null，调用方必须自己降级，绝不回退浏览器存储。
  function platformStorage() {
    if (!PLATFORM || typeof PLATFORM.getMiniToolForClient !== "function") return Promise.resolve(null);
    return PLATFORM.getMiniToolForClient(MIN_CLIENT, STORAGE_METHODS);
  }

  function save() {
    return platformStorage().then(function (miniTool) {
      if (!miniTool) {
        persisted = false;
        render();
        return "当前客户端不支持平台 Storage（需 9.46 及以上），计数仅本次会话内有效";
      }
      return miniTool.setStorage({ key: STORAGE_KEY, data: String(count) }).then(function () {
        persisted = true;
        render();
        return "已保存：" + count;
      }, function (err) {
        persisted = false;
        render();
        return "保存失败，仅本次会话内有效（" + (err && err.errMsg ? err.errMsg : "未知错误") + "）";
      });
    });
  }

  function load() {
    return platformStorage().then(function (miniTool) {
      if (!miniTool) return null;
      return miniTool.getStorage({ key: STORAGE_KEY }).then(function (res) {
        var raw = res && res.data;
        return raw === undefined || raw === null || raw === "" ? null : raw;
      }, function () {
        return null;
      });
    }).then(function (raw) {
      if (raw === null) return;
      var value = Number(raw);
      if (isFinite(value)) count = Math.max(0, Math.floor(value));
    });
  }

  function bump(step) {
    count = Math.max(0, count + step);
    render();
    save().then(setMeta);
  }

  function vibrate() {
    // 震动是锦上添花：版本不够就静默跳过，不影响计数
    if (PLATFORM && typeof PLATFORM.getMiniToolForClient === "function") {
      PLATFORM.getMiniToolForClient(9500, ["vibrateShort"]).then(function (miniTool) {
        if (miniTool) miniTool.vibrateShort();
      });
    }
  }

  mainBtn.addEventListener("click", function () {
    bump(1);
    vibrate();
  });
  minusBtn.addEventListener("click", function () {
    bump(-1);
  });
  resetBtn.addEventListener("click", function () {
    count = 0;
    render();
    save().then(setMeta);
  });

  render();
  load().then(function () {
    render();
    if (persisted || count > 0) setMeta("已从平台 Storage 恢复：" + count);
  });
}());
