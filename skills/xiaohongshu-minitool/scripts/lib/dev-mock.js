/*
 * 小红书小工具本地预览用的 window.xhs / window.xhs.AI Mock。
 *
 * 只由 scripts/dev-server.mjs 在本地预览时注入到页面，永远不会进入上传包。
 * 目标：在没有小红书客户端的情况下，验证「三级能力守卫」、参数校验、失败回调与降级路径。
 *
 * 配置来自 window.__MINITOOL_DEV_CONFIG__（dev-server 在脚本前一行注入）：
 *   {
 *     clientVersion: "9.55.0" | "unknown" | "none",   // none = 完全不注入 window.xhs
 *     noMiniTool: false,                              // true = 只有 window.xhs.launchOptions，没有 miniTool
 *     fail: ["saveImageToPhotosAlbum"],               // 这些 API 一律失败
 *     failCode: { "saveImageToPhotosAlbum": 20001 },  // 逐 API 指定 errCode
 *     latencyMs: 0,
 *     panel: true,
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
  function parseClientVersion(text) {
    if (!text || text === "current") return 9570;
    if (text === "unknown") return null;
    if (text === "none") return null;
    var m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(text).trim());
    if (!m) return 9570;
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
    saveMediaToPhotosAlbum: 9420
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
