// 把 templates/_shared/platform.js（IIFE 守卫）包装成 ESM 出口，供业务 import。
// 运行时仍挂在 window.XhsPlatform 上，和零依赖模板保持同一份实现。
import "./platform-runtime.js";

export function getClientVersion(buildVersion) {
  return window.XhsPlatform.getClientVersion(buildVersion);
}

export function applySafeArea() {
  return window.XhsPlatform.applySafeArea();
}

export function getMiniToolForClient(minimumClientVersion, methodNames) {
  return window.XhsPlatform.getMiniToolForClient(minimumClientVersion, methodNames);
}

export function readErrCode(err) {
  return window.XhsPlatform.readErrCode(err);
}
