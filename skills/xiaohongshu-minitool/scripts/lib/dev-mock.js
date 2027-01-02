/*
 * 小红书小工具本地预览用的 window.xhs / window.xhs.AI Mock。
 *
 * 只由 scripts/dev-server.mjs 在本地预览时注入到页面，永远不会进入上传包。
 * 目标：在没有小红书客户端的情况下，验证「三级能力守卫」、参数校验、失败回调与降级路径。
 *
 * 配置来自 window.__MINITOOL_DEV_CONFIG__（dev-server 在脚本前一行注入）：
 *   {
 *     clientVersion: "9.55.0" | "current" | "unknown" | "none", // current = 9.62.0（能预览全部接口）；none = 完全不注入 window.xhs
 *     noMiniTool: false,                              // true = 只有 window.xhs.launchOptions，没有 miniTool
 *     fail: ["saveImageToPhotosAlbum"],               // 这些 API 一律失败
 *     failCode: { "saveImageToPhotosAlbum": 20001 },  // 逐 API 指定 errCode
 *     latencyMs: 0,
 *     panel: true,
 *     chooseMediaCount: 1,                            // 选材 Mock 一次返回几个素材（1–18）
 *     chooseMediaTypes: ["image"],                    // 选材 Mock 返回的媒体类型，可混 image/video/livePhoto
 *     inviteEntry: { viaInvite: true, isNewUser: true, activityId: "001" }, // getShareEntryResult 的返回
 *     inviteCount: 2, newInviteCount: 1,              // getMyInviteStats 的初始累计（之后随 shareWithInvite 自增）
 *     inviteStatus: "success" | "cancelled" | "unknown", // shareWithInvite 返回的 status（默认 success）
 *     inviteDailyLimit: 5,                            // 每日分享上限，超过返回 15503
 *     algorithmsReady: ["body"],                      // 允许的 algorithmId；未列入的返回 17003
 *     algorithmsBusy: ["body"],                       // 模拟并发占用，prepare 时报 17002
 *     aiMode: "AI_NOT_ALLOWED" | "AI_QUOTA_EXCEEDED" | "AI_CONTENT_BLOCKED", // fail 含 "AI" 时用哪条拒绝原因
 *     aiEmptyChoices: false,                          // true = 成功时返回空 choices（模拟内容为空）
 *     callsExport: { intervalMs: function, send: function }, // 有则周期性上报 __MINITOOL_DEV_LOG__（dev-server 用）
 *   }
 *
 * AI 失败语义（与真实客户端对齐，业务按 errMsg 分发）：
 *   AI_NOT_ALLOWED       10002  用户没勾选「AI 对话」能力
 *   AI_QUOTA_EXCEEDED    10004  当日/单次配额用完
 *   AI_CONTENT_BLOCKED   10003  输入或输出命中内容风控
 *
 * 注意：Mock 的行为按官方文档的「参数校验 / 返回结构 / errMsg / errCode」实现，
 * 但它是本仓库的本地替身，不能代替创服模拟器与真机验收。
 */

(function (global) {
  "use strict";

  var config = global.__MINITOOL_DEV_CONFIG__ || {};
  var failList = Array.isArray(config.fail) ? config.fail.slice() : [];
  var failCode = config.failCode || {};
  var latencyMs = Number(config.latencyMs) || 0;
  var AI_FAIL_CODES = { AI_NOT_ALLOWED: 10002, AI_CONTENT_BLOCKED: 10003, AI_QUOTA_EXCEEDED: 10004 };
  var aiMode = typeof config.aiMode === "string" && AI_FAIL_CODES[config.aiMode] ? config.aiMode : "AI_NOT_ALLOWED";
  var aiEmptyChoices = config.aiEmptyChoices === true;

  // ---- 版本换算：buildVersion 末 3 位是编译序号 ----
  // "current" 取 9620（官方文档里出现过的最高门槛 9.62，postNote 的 mentionAuthor），
  // 这样才能在本地预览到 9.59 选材 / 9.61 好友榜与活动邀请 / 9.56 图像处理这些新接口；
  // 要验证低版本降级时传 --client-version 9.42.0 / 9.56.0 等显式值。
  function parseClientVersion(text) {
    if (!text || text === "current") return 9620;
    if (text === "unknown") return null;
    if (text === "none") return null;
    var m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(text).trim());
    if (!m) return 9620;
    return Number(m[1]) * 1000 + Number(m[2]) * 10 + Number(m[3]);
  }

  var CLIENT_VERSION = parseClientVersion(config.clientVersion);

  function toBuildVersion(clientVersion) {
    if (clientVersion === null) return null;
    return clientVersion * 1000 + 7; // 末尾 007 是编译序号，判断时必须忽略
  }

  var BUILD_VERSION = toBuildVersion(CLIENT_VERSION);

  // 各 API 的最小客户端版本（取自官方文档；文档未注明门槛的按容器基线 9.42 开启，仅用于预览）
  var METHOD_MIN_VERSION = {
    saveImageToPhotosAlbum: 9420,
    writeTempFile: 9420,
    postNote: 9420,
    rewardAuthor: 9420,
    setCloseRetentionEnabled: 9420,
    setStorage: 9460,
    getStorage: 9460,
    getStorageInfo: 9460,
    removeStorage: 9460,
    clearStorage: 9460,
    getWindowInfo: 9490,
    getLocation: 9490,
    interactionOpenApi: 9490,
    saveFile: 9490,
    writeFile: 9490,
    appendFile: 9490,
    readFile: 9490,
    readDir: 9490,
    statFile: 9490,
    unlink: 9490,
    mkdir: 9490,
    getFileStorageInfo: 9490,
    vibrateShort: 9500,
    vibrateLong: 9500,
    startGyroscope: 9500,
    stopGyroscope: 9500,
    onGyroscopeChange: 9500,
    offGyroscopeChange: 9500,
    addCloudStorage: 9510,
    updateCloudStorage: 9510,
    queryCloudStorage: 9510,
    removeCloudStorage: 9510,
    submitScore: 9510,
    getRankList: 9510,
    getMyRank: 9510,
    share: 9530,
    setKeepScreenOn: 9550,
    saveMediaToPhotosAlbum: 9420,
    // 9.56/9.57 起的新能力（官方文档门槛）
    prepareAlgorithm: 9560, // 3.23 图像处理（内测）
    runAlgorithm: 9560,
    releaseAlgorithm: 9560,
    chooseMedia: 9590, // 3.24 选材
    setImRankData: 9610, // 3.16.1 好友榜（内测，9.61 第一阶段）
    getImRankList: 9610,
    shareWithInvite: 9610, // 3.22 活动邀请分享（内测）
    getShareEntryResult: 9610,
    getMyInviteStats: 9610
  };

  // ---- 通用结果结构 ----
  var log = [];
  var counters = { seq: 0 };

  function nowIso() {
    return new Date().toISOString();
  }

  function record(name, args, outcome, detail, errCode) {
    counters.seq += 1;
    var entry = {
      seq: counters.seq,
      at: nowIso(),
      api: name,
      outcome: outcome,
      detail: detail || "",
      errCode: typeof errCode === "number" ? errCode : null,
      args: summarize(args)
    };
    log.push(entry);
    if (log.length > 300) log.shift();
    if (typeof global.dispatchEvent === "function" && typeof global.CustomEvent === "function") {
      try {
        global.dispatchEvent(new global.CustomEvent("minitool-mock-log"));
      } catch (e) { /* 忽略：面板还没挂载 */ }
    }
  }

  function summarize(args) {
    try {
      var text = JSON.stringify(args);
      if (typeof text !== "string") return "";
      return text.length > 160 ? text.slice(0, 157) + "..." : text;
    } catch (e) {
      return "[unserializable]";
    }
  }

  function ok(name, extra) {
    var result = { errMsg: name + ":ok" };
    if (extra) {
      Object.keys(extra).forEach(function (key) {
        result[key] = extra[key];
      });
    }
    return result;
  }

  function failure(name, errCode, message) {
    var err = new Error(message || name + ":fail");
    err.errMsg = (message && message.indexOf(name) === 0) ? message : name + ":fail " + (message || "");
    if (errCode !== undefined) err.errCode = errCode;
    return err;
  }

  // 真实客户端失败回调拿到的是纯对象 { errMsg, errCode }，不是 Error 实例。
  function failureObject(name, errCode, message) {
    var obj = { errMsg: (message && message.indexOf(name) === 0) ? message : name + ":fail " + (message || "") };
    if (errCode !== undefined) obj.errCode = errCode;
    return obj;
  }

  function shouldFail(name) {
    return failList.indexOf(name) !== -1;
  }

  function failErrCode(name, fallback) {
    return typeof failCode[name] === "number" ? failCode[name] : fallback;
  }

  // 回调 / Promise 双形态：传了 success / fail / complete 任一回调就返回 undefined
  function invoke(name, options, run) {
    options = options || {};
    var hasCallback = typeof options.success === "function" ||
      typeof options.fail === "function" ||
      typeof options.complete === "function";
    var delay = latencyMs + (shouldFail(name) ? 0 : 0);

    function settle(resolve, reject) {
      var timer = typeof setTimeout === "function" ? setTimeout : function (fn) { fn(); };
      timer(function () {
        var outcome;
        if (shouldFail(name)) {
          var code = failErrCode(name, 10001);
          outcome = { ok: false, value: failureObject(name, code, "mock: injected failure for " + name) };
        } else {
          try {
            outcome = { ok: true, value: run(options) };
          } catch (e) {
            outcome = { ok: false, value: e };
          }
        }
        if (outcome.ok) {
          try {
            var value = outcome.value === undefined ? ok(name) : outcome.value;
            record(name, options, "ok", "");
            if (typeof options.success === "function") options.success(value);
            if (typeof options.complete === "function") options.complete(value);
            resolve(value);
          } catch (e) {
            /* success 回调抛错不吞掉 */
            reject(e);
          }
        } else {
          var errValue = outcome.value;
          record(name, options, "fail", errValue.errCode, errValue.errCode);
          if (typeof options.fail === "function") options.fail(errValue);
          if (typeof options.complete === "function") options.complete(errValue);
          reject(errValue);
        }
      }, delay);
    }

    if (hasCallback) {
      settle(function () {}, function () {});
      return undefined;
    }
    return new Promise(function (resolve, reject) {
      settle(resolve, reject);
    });
  }

  function requireString(value, field, name) {
    if (typeof value !== "string" || !value.trim()) {
      throw failure(name, 10001, name + ":fail 参数 " + field + " 必须是非空字符串");
    }
    return value;
  }

  // ---- 回退到 setInterval 的陀螺仪模拟 ----
  var gyroState = { timer: null, callbacks: [] };

  function emitGyro() {
    var t = Date.now() / 1000;
    var sample = {
      x: Math.sin(t) * 0.6,
      y: Math.cos(t * 0.7) * 0.4,
      z: Math.sin(t * 0.3) * 0.2
    };
    gyroState.callbacks.slice().forEach(function (cb) {
      try { cb(sample); } catch (e) { /* 回调异常不影响其它监听 */ }
    });
  }

  // ---- 内存存储 ----
  var storage = {}; // key -> { data: string, encrypt: boolean }
  var STORAGE_LIMIT_BYTES = 10 * 1024 * 1024;
  var STORAGE_KEY_LIMIT_BYTES = 1024 * 1024;

  function utf8Bytes(text) {
    if (typeof Buffer !== "undefined") return Buffer.byteLength(text, "utf8");
    return unescape(encodeURIComponent(text)).length;
  }

  function storageUsedBytes() {
    var total = 0;
    Object.keys(storage).forEach(function (key) {
      total += utf8Bytes(key) + utf8Bytes(storage[key].data);
    });
    return total;
  }

  // ---- 内存文件系统 ----
  var USER_DATA_PATH = "xhsfile://usr";
  var files = {}; // path -> { data: string, encoding: string, mtime: number, isDir?: boolean }
  files[USER_DATA_PATH] = { data: "", encoding: "utf8", mtime: Date.now(), isDir: true };

  function isUnderUserData(filePath) {
    return typeof filePath === "string" && filePath.indexOf(USER_DATA_PATH) === 0;
  }

  function dirOf(filePath) {
    var idx = filePath.lastIndexOf("/");
    return idx <= 0 ? filePath : filePath.slice(0, idx);
  }

  // ---- 云存储 / 排行榜 ----
  var cloud = [];
  var cloudSeq = 0;
  function nextCloudId() {
    cloudSeq += 1;
    var hex = cloudSeq.toString(16);
    while (hex.length < 24) hex = "0" + hex;
    return hex;
  }

  var scores = { best: null };
  var selfNick = "红薯测试员";

  // ---- 窗口信息 ----
  function rect(left, top, width, height) {
    return { left: left, top: top, right: left + width, bottom: top + height, width: width, height: height };
  }

  function buildWindowInfo() {
    var safe = rect(0, 44, 375, 812 - 44 - 34);
    var menuButtons;
    if (CLIENT_VERSION !== null && CLIENT_VERSION >= 9550) {
      menuButtons = {
        capsule: rect(375 - 8 - 87, 48, 87, 32),
        back: null,
        me: null,
        share: null
      };
    } else {
      menuButtons = {
        capsule: null,
        back: rect(8, 48, 28, 28),
        me: rect(44, 48, 28, 28),
        share: rect(375 - 36, 48, 28, 28)
      };
    }
    return {
      pixelRatio: 2,
      screenWidth: 375,
      screenHeight: 812,
      windowWidth: 375,
      windowHeight: 812,
      statusBarHeight: 44,
      screenTop: 0,
      safeArea: safe,
      gestureArea: CLIENT_VERSION !== null && CLIENT_VERSION >= 9550
        ? rect(0, 0, 0, 0)
        : rect(0, 44, 16, 768),
      menuButtons: menuButtons
    };
  }

  // ---- 选材 / 好友榜 / 活动邀请 / 图像处理的状态与参数校验 ----
  // 这四组是 2026-12 官方新增的内测能力（chooseMedia 9.59、好友榜 9.61、活动邀请 9.61、图像处理 9.56）。
  // Mock 只按官方文档的「必填参数 / 返回结构 / errCode」做替身，方便本地跑通三级守卫与降级路径。

  var MEDIA_TYPES = ["image", "video", "livePhoto"];
  var ALGORITHM_IDS = ["body", "skin", "pose", "face", "face3d", "mesh", "pet"];
  var ALGORITHM_COUNT_FIELDS = {
    body: "contours",
    skin: "", // 肤色识别只返回 artifact，没有数量字段
    pose: "poses",
    face: "faces",
    face3d: "face3ds",
    mesh: "meshes",
    pet: "pets"
  };

  var chooseMediaConfig = {
    count: Math.min(18, Math.max(1, Number(config.chooseMediaCount) || 1)),
    types: Array.isArray(config.chooseMediaTypes) && config.chooseMediaTypes.length
      ? config.chooseMediaTypes.slice()
      : ["image"]
  };
  var ALGORITHMS_READY = Array.isArray(config.algorithmsReady) ? config.algorithmsReady.slice() : ALGORITHM_IDS.slice();
  var inviterState = {
    entry: config.inviteEntry && typeof config.inviteEntry === "object"
      ? {
        viaInvite: config.inviteEntry.viaInvite === true,
        isNewUser: config.inviteEntry.isNewUser === true,
        activityId: typeof config.inviteEntry.activityId === "string" ? config.inviteEntry.activityId : undefined
      }
      : { viaInvite: false, isNewUser: false },
    readOnce: false, // 同一次进入只有首次成功读取才可能 isNewUser: true
    inviteCount: typeof config.inviteCount === "number" ? config.inviteCount : 0,
    newInviteCount: typeof config.newInviteCount === "number" ? config.newInviteCount : 0,
    sharesToday: 0,
    dailyLimit: typeof config.inviteDailyLimit === "number" ? config.inviteDailyLimit : 5,
    // shareWithInvite 返回的 status：success / cancelled / unknown（配置 inviteStatus 或失败注入改）。
    shareStatus: ["success", "cancelled", "unknown"].indexOf(config.inviteStatus) !== -1 ? config.inviteStatus : "success"
  };
  // 活动 ID：1~10 位英文字母或数字，区分大小写，保留前导零（"001" ≠ "1"）。
  var ACTIVITY_ID_RE = /^[A-Za-z0-9]{1,10}$/;
  // config.algorithmsBusy 里的算法，prepare 时报 17002（模拟并发占用）。
  var ALGORITHMS_BUSY = Array.isArray(config.algorithmsBusy) ? config.algorithmsBusy.slice() : [];
  // 「先 prepare 再 run」的会话状态：未 prepare 直接 run 报 17001，release 后重新 prepare。
  var algorithmState = {}; // algorithmId -> { prepared: boolean }
  // 好友榜：同一实例只允许拉起一次（官方文档：不可重复拉起）。
  var IM_RANK_TYPES = ["week", "month", "all"];
  var imRank = { launched: false, own: null };

  function checkActivityId(value, name) {
    if (typeof value !== "string" || !ACTIVITY_ID_RE.test(value)) {
      throw failure(name, 10001, name + ":fail activityId 必须是 1~10 位英文字母或数字");
    }
    return value;
  }

  function checkAlgorithmId(value, name) {
    if (typeof value !== "string" || ALGORITHM_IDS.indexOf(value) === -1) {
      throw failure(name, 10001, name + ":fail algorithmId 只能是 " + ALGORITHM_IDS.join(" / "));
    }
    return value;
  }

  /** 十进制字符串，范围 [-1000000, 1000000]，不接受科学计数法。 */
  function checkRankValue(value, name) {
    if (typeof value !== "string" || !/^-?\d+(\.\d+)?$/.test(value)) {
      throw failure(name, 10001, name + ":fail value 必须是十进制数值字符串（不接受科学计数法）");
    }
    var n = Number(value);
    if (!isFinite(n) || n < -1000000 || n > 1000000) {
      throw failure(name, 10001, name + ":fail value 超出 [-1000000, 1000000]");
    }
    return value;
  }

  function mockChooseMediaFiles(types, count) {
    var files = [];
    for (var i = 0; i < count; i += 1) {
      var type = types[i % types.length];
      var seq = (temporaryFiles.seq += 1);
      var isVideo = type === "video";
      var isLive = type === "livePhoto";
      var item = {
        assetId: "mock-asset-" + seq,
        fileType: isVideo ? "video" : "image",
        tempFilePath: isLive
          ? "xhsfile://tmp/live-main-" + seq + ".jpg"
          : "xhsfile://tmp/media-" + seq + (isVideo ? ".mp4" : ".jpg"),
        width: isVideo ? 1280 : 1080,
        height: 1440,
        size: isVideo ? 2 * 1024 * 1024 : 512 * 1024,
        livePhotoStatus: isLive
      };
      if (isLive) item.liveVideoTempFilePath = "xhsfile://tmp/live-video-" + seq + ".mp4";
      files.push(item);
    }
    return files;
  }

  // 官方 data 只声明这 8 个通用字段 + 一类结果数组（数组长度即 outputCount），
  // 不要往里加官方没写的字段（业务会照着这个结构写解析代码）。
  function mockAlgorithmOutputs(algorithmId) {
    var withArtifact = algorithmId === "body" || algorithmId === "skin";
    var data = {
      algorithm: algorithmId,
      inputWidth: 1080,
      inputHeight: 1440,
      outputCount: 1,
      artifactWidth: withArtifact ? 1080 : 0,
      artifactHeight: withArtifact ? 1440 : 0,
      artifactChannels: withArtifact ? 1 : 0,
      elapsedMs: 42
    };
    var countField = ALGORITHM_COUNT_FIELDS[algorithmId];
    if (countField) data[countField] = [{ mock: true }];
    return {
      artifact: withArtifact ? new Uint8Array(4) : new Uint8Array(0),
      data: data
    };
  }

  // ---- 媒体参数校验 ----
  function checkMediaRef(value, field, name, allowVideo) {
    if (typeof value !== "string" || !value.trim()) {
      throw failure(name, 10001, name + ":fail " + field + " 必须是非空字符串");
    }
    var isData = allowVideo
      ? /^data:(image|video)\//.test(value)
      : /^data:image\//.test(value);
    var isLocal = value.indexOf("xhsfile://") === 0;
    if (!isData && !isLocal) {
      throw failure(name, 10001, name + ":fail " + field + " 只接受 data: 或本地文件路径（不接受网络地址）");
    }
    return value;
  }

  // ---- 组装 miniTool ----
  var miniTool = {};
  var temporaryFiles = { seq: 0 };

  // 门槛统一从 METHOD_MIN_VERSION 读，避免表与调用点各写一份数字而漂移。
  function defineApi(name, impl) {
    var minVersion = METHOD_MIN_VERSION[name];
    if (typeof minVersion !== "number") throw new Error("METHOD_MIN_VERSION 缺少 " + name);
    define(name, minVersion, impl);
  }

  function define(name, minVersion, impl) {
    // 版本未知（null）：SDK 在但版本拿不到，方法照常存在——业务守卫必须自己拒绝；
    // 版本已知且低于门槛：与真实客户端一致，方法不存在。
    if (CLIENT_VERSION === null || CLIENT_VERSION >= minVersion) {
      miniTool[name] = impl;
    }
  }

  miniTool.getLaunchOptions = function (options) {
    // 版本未知时接口本身照常成功，只是 miniToolEnv.buildVersion 为 null：
    // 业务读出的版本是 null，应按「版本未知」处理，不能当低版本用。
    return invoke("getLaunchOptions", options, function () {
      return ok("getLaunchOptions", { miniToolEnv: launchOptionsEnv() });
    });
  };

  function launchOptionsEnv() {
    return {
      buildVersion: BUILD_VERSION,
      userDataPath: USER_DATA_PATH,
      windowInfo: buildWindowInfo()
    };
  }

  define("getWindowInfo", 9490, function (options) {
    return invoke("getWindowInfo", options, function () {
      return ok("getWindowInfo", buildWindowInfo());
    });
  });

  define("saveImageToPhotosAlbum", 9420, function (options) {
    return invoke("saveImageToPhotosAlbum", options, function (o) {
      checkMediaRef(requireString(o.filePath, "filePath", "saveImageToPhotosAlbum"), "filePath", "saveImageToPhotosAlbum", false);
      global.__MINITOOL_DEV_ALBUM__ = global.__MINITOOL_DEV_ALBUM__ || [];
      global.__MINITOOL_DEV_ALBUM__.push({ type: "image", at: nowIso(), bytes: o.filePath.length });
      return ok("saveImageToPhotosAlbum");
    });
  });

  define("saveMediaToPhotosAlbum", 9420, function (options) {
    return invoke("saveMediaToPhotosAlbum", options, function (o) {
      if (!Array.isArray(o.items) || o.items.length === 0) {
        throw failure("saveMediaToPhotosAlbum", 10001, "saveMediaToPhotosAlbum:fail items 必须是非空数组");
      }
      var results = o.items.map(function (item, index) {
        if (!item || (item.type !== "image" && item.type !== "video" && item.type !== "livePhoto")) {
          return { index: index, errCode: 10001, errMsg: "saveMediaToPhotosAlbum:fail type 非法" };
        }
        if (item.type === "livePhoto" && !(CLIENT_VERSION !== null && CLIENT_VERSION >= 9560)) {
          return { index: index, errCode: 10002, errMsg: "saveMediaToPhotosAlbum:fail 设备不支持 Live Photo" };
        }
        return { index: index, errCode: 0, errMsg: "saveMediaToPhotosAlbum:ok" };
      });
      return ok("saveMediaToPhotosAlbum", { results: results });
    });
  });

  define("writeTempFile", 9420, function (options) {
    return invoke("writeTempFile", options, function (o) {
      var data = requireString(o.data, "data", "writeTempFile");
      temporaryFiles.seq += 1;
      return ok("writeTempFile", { filePath: "xhsfile://tmp/" + temporaryFiles.seq + ".png" });
    });
  });

  define("postNote", 9420, function (options) {
    return invoke("postNote", options, function (o) {
      if (typeof o.title === "string" && o.title.length > 20) {
        throw failure("postNote", 10001, "postNote:fail title 最长 20 字");
      }
      if (typeof o.content === "string" && o.content.length > 1000) {
        throw failure("postNote", 10001, "postNote:fail content 最长 1000 字");
      }
      var media = o.mediaInfo;
      if (!media || typeof media !== "object") {
        throw failure("postNote", 10001, "postNote:fail mediaInfo 必填");
      }
      var images = media.image_resources;
      var video = media.video_resources;
      var live = media.live_photo_resources;
      if (!images && !video && !live) {
        throw failure("postNote", 10001, "postNote:fail mediaInfo 至少提供一种资源");
      }
      if (images) {
        if (!Array.isArray(images) || images.length < 1 || images.length > 18) {
          throw failure("postNote", 10001, "postNote:fail image_resources 需要 1–18 张");
        }
        images.forEach(function (item, i) {
          checkMediaRef(item && item.url, "image_resources[" + i + "].url", "postNote", false);
        });
      }
      if (video) checkMediaRef(video.video_url, "video_resources.video_url", "postNote", true);
      if (live) {
        if (!Array.isArray(live) || live.length < 1 || live.length > 18) {
          throw failure("postNote", 10001, "postNote:fail live_photo_resources 需要 1–18 组");
        }
        live.forEach(function (item, i) {
          checkMediaRef(item && item.url, "live_photo_resources[" + i + "].url", "postNote", false);
          checkMediaRef(item && item.video_url, "live_photo_resources[" + i + "].video_url", "postNote", true);
        });
      }
      return ok("postNote");
    });
  });

  define("share", 9530, function (options) {
    return invoke("share", options, function (o) {
      if (o.type !== "card" && o.type !== "image") {
        throw failure("share", 10001, "share:fail type 只能是 card 或 image");
      }
      if (o.type === "image") checkMediaRef(o.image_resource, "image_resource", "share", false);
      return ok("share");
    });
  });

  define("interactionOpenApi", 9490, function (options) {
    return invoke("interactionOpenApi", options, function (o) {
      if (!o.payload || typeof o.payload !== "object") {
        throw failure("interactionOpenApi", 10001, "interactionOpenApi:fail payload 必填");
      }
      if (typeof o.payload.miniToolSnapshotInfo === "string" && o.payload.miniToolSnapshotInfo.length > 2048) {
        throw failure("interactionOpenApi", 10001, "interactionOpenApi:fail miniToolSnapshotInfo 最大 2KB");
      }
      return ok("interactionOpenApi", {
        routed: true,
        savedToAlbum: o.saveToAlbum !== false
      });
    });
  });

  define("getLocation", 9490, function (options) {
    return invoke("getLocation", options, function () {
      return ok("getLocation", {
        latitude: 30.2741,
        longitude: 120.1551,
        speed: 0,
        accuracy: 30,
        altitude: 0
      });
    });
  });

  // Storage（9.46+）
  ["setStorage", "getStorage", "getStorageInfo", "removeStorage", "clearStorage"].forEach(function (name) {
    var minVersion = METHOD_MIN_VERSION[name];
    define(name, minVersion, function (options) {
      return invoke(name, options, function (o) {
        if (name === "setStorage") {
          var key = requireString(o.key, "key", name);
          if (typeof o.data !== "string") {
            throw failure(name, 10001, name + ":fail data 必须是 JSON 字符串");
          }
          var bytes = utf8Bytes(o.data);
          if (bytes > STORAGE_KEY_LIMIT_BYTES) {
            throw failure(name, 10005, name + ":fail 单个 key 超过 1 MB");
          }
          var used = storageUsedBytes() - (storage[key] ? utf8Bytes(storage[key].data) : 0);
          if (used + bytes > STORAGE_LIMIT_BYTES) {
            throw failure(name, 10005, name + ":fail 小工具缓存超过 10 MB");
          }
          storage[key] = { data: o.data, encrypt: !!o.encrypt };
          return ok(name);
        }
        if (name === "getStorage") {
          var getKey = requireString(o.key, "key", name);
          var entry = storage[getKey];
          if (!entry) return ok(name, { data: "" }); // iOS 缺 key 也返回成功、data 为 ""
          if (!!o.encrypt !== entry.encrypt) {
            throw failure(name, 10001, name + ":fail encrypt 与写入时不一致");
          }
          return ok(name, { data: entry.data });
        }
        if (name === "getStorageInfo") {
          return ok(name, { keys: Object.keys(storage), usedBytes: storageUsedBytes(), limitBytes: STORAGE_LIMIT_BYTES });
        }
        if (name === "removeStorage") {
          delete storage[requireString(o.key, "key", name)];
          return ok(name);
        }
        storage = {};
        return ok(name);
      });
    });
  });

  define("vibrateShort", 9500, function (options) {
    return invoke("vibrateShort", options, function () { return ok("vibrateShort"); });
  });

  define("vibrateLong", 9500, function (options) {
    return invoke("vibrateLong", options, function () { return ok("vibrateLong"); });
  });

  define("startGyroscope", 9500, function (options) {
    return invoke("startGyroscope", options, function () {
      if (!gyroState.timer && typeof setInterval === "function") {
        gyroState.timer = setInterval(emitGyro, 120);
      }
      return ok("startGyroscope");
    });
  });

  define("stopGyroscope", 9500, function (options) {
    return invoke("stopGyroscope", options, function () {
      if (gyroState.timer && typeof clearInterval === "function") clearInterval(gyroState.timer);
      gyroState.timer = null;
      return ok("stopGyroscope");
    });
  });

  define("onGyroscopeChange", 9500, function (callback) {
    if (typeof callback !== "function") {
      throw new TypeError("onGyroscopeChange 需要函数参数");
    }
    gyroState.callbacks.push(callback);
    record("onGyroscopeChange", null, "ok", "");
  });
  define("offGyroscopeChange", 9500, function (callback) {
    if (callback === undefined) {
      gyroState.callbacks.length = 0;
    } else {
      var index = gyroState.callbacks.indexOf(callback);
      if (index >= 0) gyroState.callbacks.splice(index, 1);
    }
    record("offGyroscopeChange", null, "ok", "");
  });

  // 云存储（9.51+）
  define("addCloudStorage", 9510, function (options) {
    return invoke("addCloudStorage", options, function (o) {
      requireString(o.collection, "collection", "addCloudStorage");
      if (!Array.isArray(o.items) || o.items.length === 0) {
        throw failure("addCloudStorage", 10001, "addCloudStorage:fail items 必须是非空数组");
      }
      var data = o.items.map(function (item) {
        if (!item || typeof item.content !== "object" || item.content === null || Array.isArray(item.content)) {
          throw failure("addCloudStorage", 10001, "addCloudStorage:fail content 必须是对象");
        }
        var id = nextCloudId();
        cloud.push({ id: id, collection: o.collection, content: item.content });
        return { id: id, status: "SUCCESS" };
      });
      return ok("addCloudStorage", { data: data });
    });
  });

  define("updateCloudStorage", 9510, function (options) {
    return invoke("updateCloudStorage", options, function (o) {
      requireString(o.collection, "collection", "updateCloudStorage");
      if (!Array.isArray(o.items) || o.items.length === 0) {
        throw failure("updateCloudStorage", 10001, "updateCloudStorage:fail items 必须是非空数组");
      }
      var seen = {};
      return ok("updateCloudStorage", { data: o.items.map(function (item) {
        if (!item || typeof item.id !== "string" || seen[item.id]) {
          throw failure("updateCloudStorage", 10001, "updateCloudStorage:fail id 缺失或重复");
        }
        seen[item.id] = true;
        var row = null;
        cloud.some(function (c) { if (c.id === item.id && c.collection === o.collection) { row = c; return true; } return false; });
        if (!row) return { id: item.id, status: "FAILED" };
        row.content = item.content; // 整行覆盖
        return { id: item.id, status: "SUCCESS" };
      }) });
    });
  });

  define("queryCloudStorage", 9510, function (options) {
    return invoke("queryCloudStorage", options, function (o) {
      var limit = typeof o.limit === "number" && o.limit > 0 ? o.limit : 20;
      var pool = cloud.filter(function (row) {
        if (Array.isArray(o.ids) && o.ids.length) return o.ids.indexOf(row.id) !== -1;
        if (typeof o.collection === "string" && o.collection) return row.collection === o.collection;
        return true;
      });
      var items = pool.slice(0, limit).map(function (row) {
        return { id: row.id, collection: row.collection, content: row.content };
      });
      var payload = { items: items };
      if (!Array.isArray(o.ids) || o.ids.length === 0) {
        payload.hasMore = pool.length > items.length;
        if (payload.hasMore) payload.nextCursor = String(limit);
      }
      return ok("queryCloudStorage", payload);
    });
  });

  define("removeCloudStorage", 9510, function (options) {
    return invoke("removeCloudStorage", options, function (o) {
      requireString(o.collection, "collection", "removeCloudStorage");
      if (!Array.isArray(o.ids) || o.ids.length === 0) {
        throw failure("removeCloudStorage", 10001, "removeCloudStorage:fail ids 必须是非空数组");
      }
      return ok("removeCloudStorage", { data: o.ids.map(function (id) {
        cloud = cloud.filter(function (row) { return !(row.id === id && row.collection === o.collection); });
        return { id: id, status: "SUCCESS" };
      }) });
    });
  });

  // 排行榜（9.51+）
  define("submitScore", 9510, function (options) {
    return invoke("submitScore", options, function (o) {
      if (typeof o.score !== "number" || !isFinite(o.score) || o.score < -1000000 || o.score > 1000000) {
        throw failure("submitScore", 1004, "submitScore:fail score 必须在 -1000000 ~ 1000000");
      }
      if (scores.best === null || o.score > scores.best) scores.best = o.score;
      return ok("submitScore", { score: scores.best });
    });
  });

  define("getRankList", 9510, function (options) {
    return invoke("getRankList", options, function () {
      var list = [
        { rank: 1, score: 999.5, nickname: "模拟玩家甲" },
        { rank: 2, score: 888, nickname: "模拟玩家乙" },
        { rank: 3, score: 777, nickname: selfNick }
      ];
      return ok("getRankList", { data: list });
    });
  });

  define("getMyRank", 9510, function (options) {
    return invoke("getMyRank", options, function () {
      if (scores.best === null) return ok("getMyRank", { status: "no_score" });
      return ok("getMyRank", { status: "ok", rank: 4, score: scores.best });
    });
  });

  define("setKeepScreenOn", 9550, function (options) {
    return invoke("setKeepScreenOn", options, function () { return ok("setKeepScreenOn"); });
  });

  define("rewardAuthor", 9420, function (options) {
    return invoke("rewardAuthor", options, function () { return ok("rewardAuthor"); });
  });

  define("setCloseRetentionEnabled", 9420, function (options) {
    return invoke("setCloseRetentionEnabled", options, function () {
      return ok("setCloseRetentionEnabled");
    });
  });

  // 文件系统（9.49+，内存实现）
  define("mkdir", 9490, function (options) {
    return invoke("mkdir", options, function (o) {
      var dirPath = requireString(o.dirPath, "dirPath", "mkdir");
      if (!isUnderUserData(dirPath)) throw failure("mkdir", 10001, "mkdir:fail 只能在 userDataPath 下创建");
      files[dirPath] = { data: "", encoding: "utf8", mtime: Date.now(), isDir: true };
      return ok("mkdir");
    });
  });

  define("writeFile", 9490, function (options) {
    return invoke("writeFile", options, function (o) {
      var filePath = requireString(o.filePath, "filePath", "writeFile");
      if (!isUnderUserData(filePath)) throw failure("writeFile", 10001, "writeFile:fail 路径必须在 userDataPath 下");
      if (o.encoding !== "utf8" && o.encoding !== "base64") {
        throw failure("writeFile", 10001, "writeFile:fail encoding 只能是 utf8 或 base64");
      }
      if (typeof o.data !== "string") throw failure("writeFile", 10001, "writeFile:fail data 必须是字符串");
      files[filePath] = { data: o.data, encoding: o.encoding, mtime: Date.now() };
      return ok("writeFile", { writtenBytes: o.data.length });
    });
  });

  define("appendFile", 9490, function (options) {
    return invoke("appendFile", options, function (o) {
      var filePath = requireString(o.filePath, "filePath", "appendFile");
      var entry = files[filePath];
      if (!entry || entry.isDir) throw failure("appendFile", 50202, "appendFile:fail 文件不存在");
      entry.data += o.data;
      entry.mtime = Date.now();
      return ok("appendFile", { writtenBytes: typeof o.data === "string" ? o.data.length : 0 });
    });
  });

  define("readFile", 9490, function (options) {
    return invoke("readFile", options, function (o) {
      var filePath = requireString(o.filePath, "filePath", "readFile");
      var entry = files[filePath];
      if (!entry || entry.isDir) throw failure("readFile", 50202, "readFile:fail 文件不存在");
      var start = typeof o.position === "number" ? o.position : 0;
      var length = typeof o.length === "number" ? o.length : undefined;
      var data = length === undefined ? entry.data.slice(start) : entry.data.slice(start, start + length);
      return ok("readFile", { data: data, bytesRead: data.length, eof: start + data.length >= entry.data.length });
    });
  });

  define("readDir", 9490, function (options) {
    return invoke("readDir", options, function (o) {
      var dirPath = requireString(o.dirPath, "dirPath", "readDir");
      var names = {};
      Object.keys(files).forEach(function (filePath) {
        if (filePath === dirPath) return;
        if (dirOf(filePath) === dirPath) names[filePath.slice(dirPath.length + 1)] = true;
      });
      return ok("readDir", { files: Object.keys(names), truncated: false });
    });
  });

  define("statFile", 9490, function (options) {
    return invoke("statFile", options, function (o) {
      var filePath = requireString(o.filePath, "filePath", "statFile");
      var entry = files[filePath];
      if (!entry) throw failure("statFile", 50202, "statFile:fail 文件不存在");
      return ok("statFile", { size: entry.data.length, lastModified: entry.mtime, isDir: !!entry.isDir });
    });
  });

  define("unlink", 9490, function (options) {
    return invoke("unlink", options, function (o) {
      var filePath = requireString(o.filePath, "filePath", "unlink");
      if (!files[filePath]) throw failure("unlink", 50202, "unlink:fail 文件不存在");
      delete files[filePath];
      return ok("unlink");
    });
  });

  define("saveFile", 9490, function (options) {
    return invoke("saveFile", options, function (o) {
      requireString(o.tempFilePath, "tempFilePath", "saveFile");
      return ok("saveFile", { savedFilePath: USER_DATA_PATH + "/saved/" + (temporaryFiles.seq += 1) + ".bin" });
    });
  });

  define("getFileStorageInfo", 9490, function (options) {
    return invoke("getFileStorageInfo", options, function () {
      var used = 0;
      var count = 0;
      Object.keys(files).forEach(function (filePath) {
        if (files[filePath].isDir) return;
        used += files[filePath].data.length;
        count += 1;
      });
      return ok("getFileStorageInfo", {
        usedBytes: used,
        limitBytes: 100 * 1024 * 1024,
        fileCount: count,
        tmpUsedBytes: 0,
        writeChunkMaxBytes: 1024 * 1024,
        readChunkMaxBytes: 1024 * 1024
      });
    });
  });

  // ---- 9.56+ 内测接口：图像处理 / 选材 / 好友榜 / 活动邀请 ----

  function isPositiveInt(value) {
    return typeof value === "number" && isFinite(value) && value === Math.floor(value) && value > 0;
  }

  function textLength(value) {
    return Array.from ? Array.from(value).length : value.length;
  }

  function checkResolution(obj, field, name) {
    if (!obj || typeof obj !== "object") throw failure(name, 10001, name + ":fail " + field + " 必须是对象");
    if (!isPositiveInt(obj.maxWidth) || !isPositiveInt(obj.maxHeight)) {
      throw failure(name, 10001, name + ":fail " + field + " 的 maxWidth / maxHeight 必须是正整数且必须同时给出");
    }
    return obj;
  }

  function algorithmMeta(id) {
    if (!algorithmState[id]) algorithmState[id] = { prepared: false };
    return algorithmState[id];
  }

  defineApi("prepareAlgorithm", function (options) {
    return invoke("prepareAlgorithm", options, function (o) {
      var id = checkAlgorithmId(o.algorithmId, "prepareAlgorithm");
      if (ALGORITHMS_READY.indexOf(id) === -1) {
        throw failure("prepareAlgorithm", 17003, "prepareAlgorithm:fail 算法不可用（config.algorithmsReady 未包含 " + id + "）");
      }
      if (ALGORITHMS_BUSY.indexOf(id) !== -1) {
        throw failure("prepareAlgorithm", 17002, "prepareAlgorithm:fail 该算法有并发任务进行中（config.algorithmsBusy）");
      }
      algorithmMeta(id).prepared = true;
      return ok("prepareAlgorithm", { algorithmId: id, status: "ready" });
    });
  });

  defineApi("runAlgorithm", function (options) {
    return invoke("runAlgorithm", options, function (o) {
      var id = checkAlgorithmId(o.algorithmId, "runAlgorithm");
      if (!algorithmMeta(id).prepared) {
        throw failure("runAlgorithm", 17001, "runAlgorithm:fail 算法尚未准备完成，请先 prepareAlgorithm");
      }
      var input = o.input;
      if (!input || typeof input !== "object") {
        throw failure("runAlgorithm", 10001, "runAlgorithm:fail input 必须包含 filePath");
      }
      if (typeof input.filePath !== "string" || input.filePath.indexOf("xhsfile://") !== 0) {
        throw failure("runAlgorithm", 17004, "runAlgorithm:fail input.filePath 只接受本地文件路径（不接受网络地址 / base64 / assetId）");
      }
      return ok("runAlgorithm", {
        algorithmId: id,
        status: "success",
        outputs: mockAlgorithmOutputs(id)
      });
    });
  });

  defineApi("releaseAlgorithm", function (options) {
    return invoke("releaseAlgorithm", options, function (o) {
      var id = checkAlgorithmId(o.algorithmId, "releaseAlgorithm");
      algorithmMeta(id).prepared = false;
      return ok("releaseAlgorithm", { algorithmId: id });
    });
  });

  defineApi("chooseMedia", function (options) {
    return invoke("chooseMedia", options, function (o) {
      var types = o.mediaTypes;
      if (!Array.isArray(types) || !types.length) {
        throw failure("chooseMedia", 10001, "chooseMedia:fail mediaTypes 必须是非空数组");
      }
      var seen = {};
      types.forEach(function (type) {
        if (typeof type !== "string" || MEDIA_TYPES.indexOf(type) === -1) {
          throw failure("chooseMedia", 10001, "chooseMedia:fail mediaTypes 只能包含 image / video / livePhoto");
        }
        if (seen[type]) throw failure("chooseMedia", 10001, "chooseMedia:fail mediaTypes 不能重复（" + type + "）");
        seen[type] = true;
      });
      var min = o.minSelectCount;
      var max = o.maxSelectCount;
      if (!isPositiveInt(min) || !isPositiveInt(max)) {
        throw failure("chooseMedia", 10001, "chooseMedia:fail minSelectCount / maxSelectCount 必须是正整数");
      }
      if (min > max || max > 18) {
        throw failure("chooseMedia", 10001, "chooseMedia:fail 选择数量必须是 1 ≤ minSelectCount ≤ maxSelectCount ≤ 18");
      }
      if (o.imageConfig !== undefined && o.exportImageConfig !== undefined) {
        throw failure("chooseMedia", 10001, "chooseMedia:fail imageConfig 与 exportImageConfig 互斥");
      }
      if (o.imageConfig !== undefined) checkResolution(o.imageConfig, "imageConfig", "chooseMedia");
      if (o.exportImageConfig !== undefined) checkResolution(o.exportImageConfig, "exportImageConfig", "chooseMedia");
      if (o.maxVideoResolution !== undefined) checkResolution(o.maxVideoResolution, "maxVideoResolution", "chooseMedia");
      if (o.maxVideoDurationMs !== undefined && !isPositiveInt(o.maxVideoDurationMs)) {
        throw failure("chooseMedia", 10001, "chooseMedia:fail maxVideoDurationMs 必须是正整数");
      }
      if (o.allowedMimeTypes !== undefined) {
        if (!Array.isArray(o.allowedMimeTypes)) throw failure("chooseMedia", 10001, "chooseMedia:fail allowedMimeTypes 必须是字符串数组");
        o.allowedMimeTypes.forEach(function (mime) {
          if (typeof mime !== "string" || !mime) throw failure("chooseMedia", 10001, "chooseMedia:fail allowedMimeTypes 只能是字符串数组");
        });
      }
      if (o.defaultSelectedList !== undefined) {
        if (!Array.isArray(o.defaultSelectedList)) throw failure("chooseMedia", 10001, "chooseMedia:fail defaultSelectedList 必须是数组");
        o.defaultSelectedList.forEach(function (item) {
          if (!item || typeof item !== "object" || typeof item.assetId !== "string" || !item.assetId) {
            throw failure("chooseMedia", 10001, "chooseMedia:fail defaultSelectedList 每项都必须带非空 assetId");
          }
        });
      }
      if (o.guideText !== undefined && typeof o.guideText !== "string") {
        throw failure("chooseMedia", 10001, "chooseMedia:fail guideText 必须是字符串");
      }
      // Mock 配置的素材类型必须落在调用方允许的范围内，否则退回第一个类型。
      var wanted = chooseMediaConfig.types.filter(function (t) { return types.indexOf(t) !== -1; });
      var actualTypes = wanted.length ? wanted : [types[0]];
      // Mock 一次返回固定个素材；配置值超出 [min, max] 时收敛到范围内，避免替身自己「选不满」。
      var count = Math.min(max, Math.max(min, chooseMediaConfig.count));
      return ok("chooseMedia", { tempFiles: mockChooseMediaFiles(actualTypes, count) });
    });
  });

  defineApi("setImRankData", function (options) {
    return invoke("setImRankData", options, function (o) {
      if (o.dataType !== 0) throw failure("setImRankData", 10001, "setImRankData:fail dataType 当前只支持 0");
      checkRankValue(o.value, "setImRankData");
      if (o.display !== undefined && o.display !== null) {
        if (typeof o.display !== "string") throw failure("setImRankData", 10001, "setImRankData:fail display 必须是纯文本字符串");
        if (textLength(o.display) > 10) throw failure("setImRankData", 10001, "setImRankData:fail display 不能超过 10 个字");
      }
      imRank.own = { value: o.value, display: o.display };
      return ok("setImRankData");
    });
  });

  defineApi("getImRankList", function (options) {
    return invoke("getImRankList", options, function (o) {
      if (o.dataType !== 0) throw failure("getImRankList", 10001, "getImRankList:fail dataType 当前只支持 0");
      if (IM_RANK_TYPES.indexOf(o.rankType) === -1) {
        throw failure("getImRankList", 10001, "getImRankList:fail rankType 只能是 week / month / all（不支持 day）");
      }
      if (o.relationType !== undefined && o.relationType !== "friend") {
        throw failure("getImRankList", 10001, "getImRankList:fail relationType 当前只支持 friend");
      }
      if (o.rankTitle !== undefined) {
        if (typeof o.rankTitle !== "string") throw failure("getImRankList", 10001, "getImRankList:fail rankTitle 必须是字符串");
        if (textLength(o.rankTitle) > 10) throw failure("getImRankList", 10001, "getImRankList:fail rankTitle 不能超过 10 个字");
      }
      if (o.suffix !== undefined) {
        if (typeof o.suffix !== "string") throw failure("getImRankList", 10001, "getImRankList:fail suffix 必须是字符串");
        if (textLength(o.suffix) > 2) throw failure("getImRankList", 10001, "getImRankList:fail suffix 不能超过 2 个字");
      }
      if (imRank.launched) throw failure("getImRankList", 10001, "getImRankList:fail 同一实例不可重复拉起排行榜");
      imRank.launched = true;
      return ok("getImRankList");
    });
  });

  defineApi("shareWithInvite", function (options) {
    return invoke("shareWithInvite", options, function (o) {
      checkActivityId(o.activityId, "shareWithInvite");
      if (inviterState.sharesToday >= inviterState.dailyLimit) {
        throw failure("shareWithInvite", 15503, "shareWithInvite:fail 已达当日分享上限（" + inviterState.dailyLimit + " 次）");
      }
      inviterState.sharesToday += 1;
      if (inviterState.shareStatus === "success") {
        inviterState.inviteCount += 1;
        inviterState.newInviteCount += 1;
      }
      return ok("shareWithInvite", { status: inviterState.shareStatus });
    });
  });

  defineApi("getShareEntryResult", function (options) {
    return invoke("getShareEntryResult", options, function () {
      // 同一次进入里只有首次成功读取才可能 isNewUser: true。
      var first = !inviterState.readOnce;
      inviterState.readOnce = true;
      var result = {
        viaInvite: inviterState.entry.viaInvite,
        isNewUser: first ? inviterState.entry.isNewUser : false
      };
      if (inviterState.entry.activityId !== undefined) result.activityId = inviterState.entry.activityId;
      return ok("getShareEntryResult", result);
    });
  });

  defineApi("getMyInviteStats", function (options) {
    return invoke("getMyInviteStats", options, function (o) {
      checkActivityId(o.activityId, "getMyInviteStats");
      return ok("getMyInviteStats", {
        inviteCount: inviterState.inviteCount,
        newInviteCount: inviterState.newInviteCount
      });
    });
  });

  // ---- AI（按 window.xhs.AI 提供）----
  // 失败注入：fail 含 "AI" 时按 config.aiMode 选拒绝原因（默认 AI_NOT_ALLOWED），
  // errCode 依次为 AI_NOT_ALLOWED 10002 / AI_CONTENT_BLOCKED 10003 / AI_QUOTA_EXCEEDED 10004，
  // 可用 failCode.AI 覆盖。成功时 config.aiEmptyChoices 为 true 则返回空 choices。
  function buildAI() {
    function mockReply(modelName, text) {
      var usage = text ? { promptTokens: text.length + 8, completionTokens: text.length, totalTokens: text.length * 2 + 8 }
        : { promptTokens: 8, completionTokens: 0, totalTokens: 8 };
      return { choices: [], usage: usage, model: modelName || "unknown" };
    }
    return {
      createModel: function (modelName) {
        record("AI.createModel", { model: modelName }, "ok", "");
        return {
          generateText: function (params) {
            return new Promise(function (resolve, reject) {
              var delay = typeof setTimeout === "function" ? setTimeout : function (fn) { fn(); };
              delay(function () {
                if (failList.indexOf("AI") !== -1) {
                  var code = failErrCode("AI", AI_FAIL_CODES[aiMode]);
                  record("AI.generateText", params, "fail", aiMode, code);
                  var err = failure("AI.generateText", code, aiMode);
                  err.errMsg = aiMode;
                  reject(err);
                  return;
                }
                var messages = (params && params.messages) || [];
                var lastUser = "";
                messages.forEach(function (m) { if (m && m.role === "user") lastUser = String(m.content || ""); });
                record("AI.generateText", params, "ok", modelName);
                var text = aiEmptyChoices ? "" : "（Mock 模型 " + (modelName || "unknown") + "）收到：" +
                  (lastUser ? lastUser.slice(0, 60) : "空输入") +
                  "。这里是本地预览返回的示例文本。";
                var reply = mockReply(modelName, text);
                if (text) reply.choices = [{ message: { role: "assistant", content: text }, finishReason: "stop" }];
                resolve(reply);
              }, latencyMs);
            });
          }
        };
      }
    };
  }

  // ---- 装配 window.xhs ----
  if (config.clientVersion !== "none") {
    var xhs = {};
    xhs.launchOptions = {
      miniToolEnv: {
        buildVersion: BUILD_VERSION,
        userDataPath: USER_DATA_PATH,
        windowInfo: buildWindowInfo()
      }
    };
    if (!config.noMiniTool) {
      xhs.miniTool = miniTool;
      xhs.AI = buildAI();
    }
    global.xhs = xhs;
  }

  // ---- 调用日志导出（dev-server 的 /__calls.json 与 --log-json 用）----
  // 页面里跑，返回 JSON 字符串：{ items: [{seq,at,api,args,outcome,detail,errCode}], state: {clientVersion} }。
  // dev-server 把 mock 作为静态源码下发，拿不到这里的闭包，所以由页面侧整形、服务端只负责存与回。
  global.__MINITOOL_DEV_EXPORT__ = function () {
    return JSON.stringify({
      items: log.map(function (e) {
        return {
          seq: e.seq,
          at: e.at,
          api: e.api,
          args: e.args,
          outcome: e.outcome,
          detail: e.detail,
          errCode: typeof e.errCode === "number" ? e.errCode : null
        };
      }),
      state: { clientVersion: CLIENT_VERSION }
    });
  };

  // 有 callsExport 配置时周期性上报（dev-server 注入的脚本用它 POST 到 /__minitool_dev/calls 落盘）
  var exportCfg = config.callsExport;
  if (exportCfg && typeof exportCfg.send === "function" && typeof global.setInterval === "function") {
    var intervalMs = typeof exportCfg.intervalMs === "function" ? Number(exportCfg.intervalMs()) : Number(exportCfg.intervalMs);
    if (Number.isFinite(intervalMs) && intervalMs > 0) {
      global.setInterval(function () {
        try {
          exportCfg.send(global.__MINITOOL_DEV_EXPORT__());
        } catch (e) { /* 忽略：上报失败不影响页面 */ }
      }, intervalMs);
    }
  }

  global.__MINITOOL_DEV_LOG__ = log;
  global.__MINITOOL_DEV_STATE__ = {
    get clientVersion() { return CLIENT_VERSION; },
    get buildVersion() { return BUILD_VERSION; },
    storage: function () { return storage; },
    reset: function () {
      log.length = 0;
      storage = {};
      cloud = [];
      scores = { best: null };
    }
  };

  // ---- 开发面板（仅在浏览器里挂载，且可被 __devPanel=0 关掉） ----
  if (config.panel !== false && typeof global.document !== "undefined" && global.document.body) {
    mountPanel(global.document, global);
  }

  function mountPanel(doc, win) {
    var panel = doc.createElement("div");
    panel.id = "__minitool_dev_panel__";
    panel.style.cssText = [
      "position:fixed",
      "right:8px",
      "bottom:8px",
      "z-index:2147483647",
      "font:12px/1.4 -apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif",
      "color:#111",
      "background:rgba(255,255,255,.96)",
      "border:1px solid #d8d8de",
      "border-radius:10px",
      "box-shadow:0 6px 24px rgba(0,0,0,.12)",
      "max-width:300px"
    ].join(";");

    var head = doc.createElement("div");
    head.style.cssText = "display:flex;align-items:center;gap:6px;padding:6px 8px;cursor:pointer;user-select:none;";
    var title = doc.createElement("strong");
    title.textContent = "Mock " + (CLIENT_VERSION === null ? "版本未知" : "9." + String(CLIENT_VERSION).slice(1, 3) + "." + String(CLIENT_VERSION).slice(3));
    var toggle = doc.createElement("span");
    toggle.textContent = "收起";
    toggle.style.cssText = "margin-left:auto;color:#888;";
    head.appendChild(title);
    head.appendChild(toggle);

    var body = doc.createElement("div");
    body.style.cssText = "padding:0 8px 8px;max-height:220px;overflow:auto;";
    var hint = doc.createElement("p");
    hint.style.cssText = "margin:0 0 6px;color:#8a8a95;";
    hint.textContent = "仅本地预览注入；失败注入与版本切换见 dev-server 参数。";
    var list = doc.createElement("ul");
    list.style.cssText = "margin:0;padding:0;list-style:none;";
    body.appendChild(hint);
    body.appendChild(list);
    panel.appendChild(head);
    panel.appendChild(body);
    doc.body.appendChild(panel);

    function renderLog() {
      list.textContent = "";
      var items = log.slice(-12).reverse();
      if (items.length === 0) {
        var empty = doc.createElement("li");
        empty.style.cssText = "color:#8a8a95;";
        empty.textContent = "还没有平台 API 调用";
        list.appendChild(empty);
        return;
      }
      items.forEach(function (item) {
        var li = doc.createElement("li");
        li.style.cssText = "padding:2px 0;border-top:1px solid #f0f0f3;";
        var name = doc.createElement("span");
        name.textContent = item.api;
        var tag = doc.createElement("span");
        tag.textContent = item.outcome === "ok" ? " ok" : " fail(" + item.detail + ")";
        tag.style.cssText = item.outcome === "ok" ? "color:#0a7d32;" : "color:#c02626;";
        li.appendChild(name);
        li.appendChild(tag);
        list.appendChild(li);
      });
    }

    renderLog();
    if (typeof win.addEventListener === "function") {
      win.addEventListener("minitool-mock-log", renderLog);
    }
    head.addEventListener("click", function () {
      var hidden = body.style.display === "none";
      body.style.display = hidden ? "" : "none";
      toggle.textContent = hidden ? "收起" : "展开";
      if (hidden) renderLog();
    });
  }
})(typeof window !== "undefined" ? window : this);
