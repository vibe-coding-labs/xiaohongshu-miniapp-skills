// Vite 模板的业务入口。构建目标 ES2017，事件用 addEventListener。
import "./style.css";
import { getClientVersion, applySafeArea } from "./platform.js";

function setStatus(text) {
  const el = document.getElementById("status");
  if (el) el.textContent = text;
}

function boot() {
  applySafeArea().catch(function () {});
  window.XhsPlatform.getBuildVersion().then(function (buildVersion) {
    const version = getClientVersion(buildVersion);
    if (version === null) {
      setStatus("客户端版本未知：平台能力按不可用处理。");
      return;
    }
    setStatus("客户端 9." + String(version).slice(1, 3) + "." + String(version).slice(3) + "，可以开始开发。");
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
