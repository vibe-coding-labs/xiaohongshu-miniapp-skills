/*
 * xhs 平台能力守卫（各模板共用同一份，源文件放在 templates/_shared/，构建/初始化时复制到项目根）。
 *
 * 只做三件事：
 *   1. 三级判空：window.xhs.miniTool → 客户端版本达标 → 方法存在；版本未知一律当不可用；
 *   2. 安全区 / 顶部胶囊避让（--safe-top / --safe-bottom / --content-top）；
 *   3. 统一错误对象读取（errCode / errMsg），绝不回退浏览器存储。
 *
 * 用法：
 *   var XhsPlatform = window.XhsPlatform;
 *   XhsPlatform.getMiniToolForClient(9420, ["saveImageToPhotosAlbum"]).then(function (miniTool) { ... });
 *
 * 兼容 Chrome 61 / ES2017；不依赖任何框架。
 */

(function (global) {
  "use strict";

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

  var cachedBuildVersion;
  var cacheValid = false;

  function getBuildVersion(force) {
    if (cacheValid && !force) return Promise.resolve(cachedBuildVersion);

    var xhs = global.xhs;
    var syncBuildVersion = readBuildVersion(xhs && xhs.launchOptions);
    if (syncBuildVersion !== null) {
      cachedBuildVersion = syncBuildVersion;
      cacheValid = true;
      return Promise.resolve(syncBuildVersion);
    }

    var miniTool = xhs && xhs.miniTool;
    if (!miniTool || typeof miniTool.getLaunchOptions !== "function") {
      cacheValid = true;
      cachedBuildVersion = null;
      return Promise.resolve(null); // 版本未知
    }

    return miniTool.getLaunchOptions().then(function (launchOptions) {
      var value = readBuildVersion(launchOptions);
      cachedBuildVersion = value;
      cacheValid = true;
      return value;
    }, function () {
      cacheValid = true;
      cachedBuildVersion = null;
      return null; // 版本未知
    });
  }

  /**
   * 取得满足版本门槛、且所需方法全部存在的 miniTool；否则返回 null。
   * 版本未知 / SDK 缺失 / 方法缺失 → null。调用方据此走降级，不得回退浏览器存储。
   */
  function getMiniToolForClient(minimumClientVersion, methodNames) {
    return getBuildVersion().then(function (buildVersion) {
      if (!isClientVersionAtLeast(buildVersion, minimumClientVersion)) return null;
      var xhs = global.xhs;
      var miniTool = xhs && xhs.miniTool;
      if (!miniTool) return null;
      var names = methodNames || [];
      for (var i = 0; i < names.length; i += 1) {
        if (typeof miniTool[names[i]] !== "function") return null;
      }
      return miniTool;
    });
  }

  /** 读取失败对象里的 errCode（可能是数字或字符串），拿不到返回 null。 */
  function readErrCode(err) {
    if (!err) return null;
    var code = err.errCode;
    if (typeof code === "number") return code;
    if (typeof code === "string" && code !== "" && isFinite(Number(code))) return Number(code);
    return null;
  }

  function readErrMsg(err) {
    return (err && typeof err.errMsg === "string" && err.errMsg) || "";
  }

  // ---- 安全区 / 胶囊避让 ----
  function visibleRect(rect) {
    return rect && rect.width > 0 && rect.height > 0 ? rect : null;
  }

  function applyRect(root, info, gap) {
    var safe = (info && info.safeArea) || { top: 0, bottom: 0 };
    var menuButtons = (info && info.menuButtons) || {};
    var rects = [visibleRect(menuButtons.capsule)];
    if (!rects[0]) {
      rects = [visibleRect(menuButtons.back), visibleRect(menuButtons.me), visibleRect(menuButtons.share)];
    }
    var bottom = rects.reduce(function (max, rect) {
      return rect ? Math.max(max, rect.bottom || 0) : max;
    }, 0);
    var contentTop = Math.max(safe.top || 0, bottom);
    var spacing = typeof gap === "number" ? gap : 8;

    root.style.setProperty("--content-top", (contentTop + spacing) + "px");
    root.style.setProperty("--safe-top", (safe.top || 0) + "px");
    root.style.setProperty("--safe-bottom", (safe.bottom || 0) + "px");
  }

  /**
   * 首帧用 launchOptions 快照，布局完成后用 getWindowInfo 实测值覆盖。
   * 拿不到窗口信息时保持 CSS 里 env() / 默认留白，不阻断业务。
   */
  function applySafeArea() {
    if (typeof global.document === "undefined") return Promise.resolve(null);
    var root = global.document.documentElement;
    var xhs = global.xhs;
    var snapshot = xhs && xhs.launchOptions && xhs.launchOptions.miniToolEnv && xhs.launchOptions.miniToolEnv.windowInfo;
    if (snapshot) applyRect(root, snapshot);

    return getMiniToolForClient(9490, ["getWindowInfo"]).then(function (miniTool) {
      if (!miniTool) return null;
      return miniTool.getWindowInfo().then(function (info) {
        applyRect(root, info);
        return info;
      }, function () {
        return null;
      });
    });
  }

  /** 把 windowInfo 快照放到 CSS 变量上，供首帧静态布局使用。 */
  function snapshotToVariables(info) {
    if (typeof global.document === "undefined" || !info) return;
    applyRect(global.document.documentElement, info);
  }

  global.XhsPlatform = {
    readBuildVersion: readBuildVersion,
    getClientVersion: getClientVersion,
    isClientVersionAtLeast: isClientVersionAtLeast,
    getBuildVersion: getBuildVersion,
    getMiniToolForClient: getMiniToolForClient,
    readErrCode: readErrCode,
    readErrMsg: readErrMsg,
    applySafeArea: applySafeArea,
    snapshotToVariables: snapshotToVariables
  };
})(typeof window !== "undefined" ? window : this);
