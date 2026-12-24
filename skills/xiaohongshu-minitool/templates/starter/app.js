// 小红书小工具起步脚本：安全区、版本守卫、相册保存示例。
// 只使用 ES2017 语法，事件统一 addEventListener，平台能力缺失时优雅降级。

(function () {
  "use strict";

  var MIN_SAVE_IMAGE_CLIENT = 9420; // 9.42.0

  function $(id) {
    return document.getElementById(id);
  }

  function setStatus(text) {
    var el = $("status");
    if (el) el.textContent = text;
  }

  // ---- 1. 客户端版本：同步优先，失败再异步 ----
  function readBuildVersion(launchOptions) {
    var miniToolEnv = launchOptions && launchOptions.miniToolEnv;
    var value = miniToolEnv && miniToolEnv.buildVersion;
    if (typeof value !== "number" && typeof value !== "string") return null;
    if (!/^[1-9]\d{6,}$/.test(String(value))) return null;
    var version = Number(value);
    return Number.isSafeInteger(version) ? version : null;
  }

  function getClientVersion(buildVersion) {
    return Number.isSafeInteger(buildVersion) && buildVersion > 0
      ? Math.floor(buildVersion / 1000)
      : null;
  }

  function isClientVersionAtLeast(buildVersion, minimumClientVersion) {
    var clientVersion = getClientVersion(buildVersion);
    return clientVersion !== null && clientVersion >= minimumClientVersion;
  }

  function getBuildVersion() {
    var xhs = window.xhs;
    var syncBuildVersion = readBuildVersion(xhs && xhs.launchOptions);
    if (syncBuildVersion !== null) return Promise.resolve(syncBuildVersion);

    var miniTool = xhs && xhs.miniTool;
    if (!miniTool || typeof miniTool.getLaunchOptions !== "function") {
      return Promise.resolve(null);
    }
    return miniTool.getLaunchOptions().then(readBuildVersion, function () {
      return null; // 版本未知
    });
  }

  function getMiniToolForClient(minimumClientVersion, methodNames) {
    return getBuildVersion().then(function (buildVersion) {
      if (!isClientVersionAtLeast(buildVersion, minimumClientVersion)) return null;
      var miniTool = window.xhs && window.xhs.miniTool;
      if (!miniTool) return null;
      for (var i = 0; i < methodNames.length; i += 1) {
        if (typeof miniTool[methodNames[i]] !== "function") return null;
      }
      return miniTool;
    });
  }

  // ---- 2. 安全区 / 顶部宿主按钮避让 ----
  function applySafeArea(info) {
    var root = document.documentElement;
    var safe = (info && info.safeArea) || { top: 0, bottom: 0 };
    var menuButtons = (info && info.menuButtons) || {};
    var isVisibleRect = function (rect) {
      return rect && rect.width > 0 && rect.height > 0;
    };
    var buttonRects = isVisibleRect(menuButtons.capsule)
      ? [menuButtons.capsule]
      : [menuButtons.back, menuButtons.me, menuButtons.share].filter(isVisibleRect);
    var top = buttonRects.reduce(function (max, rect) {
      return Math.max(max, rect.bottom);
    }, safe.top || 0);

    root.style.setProperty("--safe-top", top + "px");
    root.style.setProperty("--safe-bottom", (safe.bottom || 0) + "px");
  }

  function readWindowInfo() {
    // launchOptions.miniToolEnv.windowInfo 可用作首帧快照
    var xhs = window.xhs;
    var snapshot = xhs && xhs.launchOptions &&
      xhs.launchOptions.miniToolEnv && xhs.launchOptions.miniToolEnv.windowInfo;
    if (snapshot) applySafeArea(snapshot);

    return getMiniToolForClient(9490, ["getWindowInfo"]).then(function (miniTool) {
      if (!miniTool) return null;
      return miniTool.getWindowInfo().then(function (info) {
        applySafeArea(info);
        return info;
      }, function () {
        return null;
      });
    });
  }

  // ---- 3. 响应用户点击：保存 Canvas 到相册 ----
  function saveCanvasToAlbum() {
    var canvas = $("resultCanvas");
    if (!canvas || typeof canvas.toDataURL !== "function") {
      setStatus("暂无可保存的内容");
      return Promise.resolve();
    }

    return getMiniToolForClient(MIN_SAVE_IMAGE_CLIENT, ["saveImageToPhotosAlbum"])
      .then(function (miniTool) {
        if (!miniTool) {
          setStatus("当前版本暂不支持保存到相册");
          return;
        }
        setStatus("正在保存…");
        // 直接在点击处理器里调用，保证用户手势有效
        return miniTool.saveImageToPhotosAlbum({
          filePath: canvas.toDataURL("image/png")
        }).then(function () {
          setStatus("已保存到相册");
        }, function (err) {
          setStatus("保存失败：" + ((err && err.errCode) || "未知错误"));
        });
      });
  }

  // ---- 4. 启动 ----
  function boot() {
    var placeholder = $("placeholder");
    var content = $("content");
    var saveButton = $("saveButton");

    // 这里换成真实的初始化逻辑；失败时保留静态首屏并给重试
    if (content) content.hidden = false;
    if (placeholder) placeholder.hidden = true;

    if (saveButton) {
      saveButton.hidden = false;
      saveButton.addEventListener("click", saveCanvasToAlbum);
    }

    readWindowInfo();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
