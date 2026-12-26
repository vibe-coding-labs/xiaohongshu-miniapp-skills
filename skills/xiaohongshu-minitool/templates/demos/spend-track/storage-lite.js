/**
 * storage-lite —— 平台 Storage 的安全封装（约 4 KiB）。
 *
 * 小工具**没有**浏览器端的持久化（容器的本地存储接口被禁用，也不会退化成网页存储）。
 * 持久化只有一条路：window.xhs.miniTool.*Storage（客户端 9.46 起）。
 *
 * 这层封装解决三件容易踩的事：
 *   1. 三级守卫（SDK → 9.46 版本门槛 → 方法存在）集中做一次，调用方不用重复写；
 *   2. JSON 序列化 + 容量错误（STORAGE_LIMIT_EXCEEDED）统一处理，不吞错误；
 *   3. 内存兜底只在**当次会话内**有效（明确标记 persisted=false），绝不假装已落盘。
 *
 * 用法：
 *   StorageLite.set('todo', [{ text: '买菜' }]).then(function (r) {
 *     // r.ok === false 时 r.code 说明原因：UNSUPPORTED / QUOTA / SERIALIZE / UNKNOWN
 *   });
 *   StorageLite.get('todo', []).then(function (list) { ... });
 *   StorageLite.available().then(function (ok) { ... });
 *
 * 需要先加载 templates/_shared/platform.js（提供 window.XhsPlatform）。
 */
(function (global) {
  'use strict';

  var MIN_CLIENT = 9460; // 9.46.0
  var METHODS = ['setStorage', 'getStorage', 'removeStorage', 'clearStorage', 'getStorageInfo'];

  function platform() {
    return global.XhsPlatform;
  }

  function ready() {
    var p = platform();
    return p && typeof p.getMiniToolForClient === 'function'
      ? p.getMiniToolForClient(MIN_CLIENT, METHODS)
      : global.Promise.resolve(null);
  }

  function sessionStore() {
    if (!sessionStore.store) sessionStore.store = {};
    return sessionStore.store;
  }

  function errCode(err) {
    var p = platform();
    if (p && typeof p.readErrCode === 'function') return p.readErrCode(err);
    return (err && err.errCode) || null;
  }

  function errMsg(err) {
    return (err && typeof err.errMsg === 'string' && err.errMsg) || String(err && err.message || '') || '未知错误';
  }

  function classify(err) {
    var code = errCode(err);
    var msg = errMsg(err);
    if (code === 70001 || /quota|limit|exceed|超限|容量/i.test(msg)) return 'QUOTA';
    return 'UNKNOWN';
  }

  /** 是否可用（客户端 ≥ 9.46 且方法齐全）。 */
  function available() {
    return ready().then(function (miniTool) { return !!miniTool; });
  }

  /**
   * 写。value 会被 JSON 序列化（字符串则原样存）。
   * 返回 Promise<{ ok, persisted, code?, message? }>。
   */
  function set(key, value) {
    var text;
    try {
      text = typeof value === 'string' ? value : JSON.stringify(value);
    } catch (error) {
      return global.Promise.resolve({ ok: false, persisted: false, code: 'SERIALIZE', message: '值无法 JSON 序列化：' + error.message });
    }
    return ready().then(function (miniTool) {
      if (!miniTool || typeof miniTool.setStorage !== 'function') {
        sessionStore()[key] = text;
        return { ok: false, persisted: false, code: 'UNSUPPORTED', message: '客户端低于 9.46 或平台 Storage 不可用，仅本次会话内保留' };
      }
      return miniTool.setStorage({ key: key, data: text }).then(function () {
        return { ok: true, persisted: true };
      }, function (err) {
        sessionStore()[key] = text;
        return { ok: false, persisted: false, code: classify(err), message: errMsg(err) + '（仅本次会话内保留）' };
      });
    });
  }

  /**
   * 读。缺失时返回 defaultValue。返回 Promise<{ ok, value, persisted }>。
   */
  function get(key, defaultValue) {
    return ready().then(function (miniTool) {
      if (!miniTool || typeof miniTool.getStorage !== 'function') {
        var session = sessionStore()[key];
        if (session === undefined) return { ok: true, value: defaultValue, persisted: false };
        return { ok: true, value: parse(session, defaultValue), persisted: false };
      }
      return miniTool.getStorage({ key: key }).then(function (res) {
        var raw = res && (res.data !== undefined ? res.data : res);
        return { ok: true, value: parse(raw, defaultValue), persisted: true };
      }, function () {
        var session2 = sessionStore()[key];
        if (session2 !== undefined) return { ok: true, value: parse(session2, defaultValue), persisted: false };
        return { ok: true, value: defaultValue, persisted: true };
      });
    });
  }

  function parse(raw, fallback) {
    if (raw === undefined || raw === null || raw === '') return fallback;
    if (typeof raw !== 'string') return raw;
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }

  /** 删一个 key。返回 Promise<boolean>（true = 平台侧确实删掉了）。 */
  function remove(key) {
    delete sessionStore()[key];
    return ready().then(function (miniTool) {
      if (!miniTool || typeof miniTool.removeStorage !== 'function') return false;
      return miniTool.removeStorage({ key: key }).then(function () { return true; }, function () { return false; });
    });
  }

  /** 清空平台 Storage。返回 Promise<boolean>。 */
  function clear() {
    sessionStore.store = {};
    return ready().then(function (miniTool) {
      if (!miniTool || typeof miniTool.clearStorage !== 'function') return false;
      return miniTool.clearStorage().then(function () { return true; }, function () { return false; });
    });
  }

  /** 容量信息（当前大小 / 上限），拿不到返回 null。 */
  function info() {
    return ready().then(function (miniTool) {
      if (!miniTool || typeof miniTool.getStorageInfo !== 'function') return null;
      return miniTool.getStorageInfo().then(function (res) { return res || null; }, function () { return null; });
    });
  }

  global.StorageLite = {
    available: available,
    set: set,
    get: get,
    remove: remove,
    clear: clear,
    info: info,
    MIN_CLIENT: MIN_CLIENT
  };
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this)));
