# 客户端版本判断

在调用新能力前判断当前客户端是否满足版本要求。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version)

## 3.6 客户端版本判断

> [!NOTE]
> 💡 `buildVersion` 的末 3 位是编译 / 打包序号，判断客户端版本时必须忽略。
> 例如 `9462004` 表示客户端 `9.46.2`、编译序号 `004`。

`window.xhs`、`launchOptions`、`miniToolEnv` 和
`buildVersion` 都可能缺失，同步读取时必须逐级判空。同步值不存在时，
在确认 `window.xhs.miniTool.getLaunchOptions` 是函数后，再异步获取客户端值。
两种方式都无法取得有效版本号时，状态为**版本未知**：不得按低版本进入浏览器存储兼容路径。
客户端版本仅用于对应原生接口的版本判断，不能代替操作系统、实际 WebView 内核或权限检查。

```js
function readBuildVersion(launchOptions) {
  const miniToolEnv = launchOptions && launchOptions.miniToolEnv;
  const value = miniToolEnv && miniToolEnv.buildVersion;
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (!/^[1-9]\d{6,}$/.test(String(value))) return null;
  const version = Number(value);
  return Number.isSafeInteger(version) ? version : null;
}

async function getBuildVersion() {
  const xhs = window.xhs;
  const syncBuildVersion = readBuildVersion(xhs && xhs.launchOptions);
  if (syncBuildVersion !== null) return syncBuildVersion;

  const miniTool = xhs && xhs.miniTool;
  if (!miniTool || typeof miniTool.getLaunchOptions !== "function") return null;

  try {
    const launchOptions = await miniTool.getLaunchOptions();
    return readBuildVersion(launchOptions);
  } catch (error) {
    console.warn("getLaunchOptions failed; client version remains unknown");
    return null;
  }
}

function getClientVersion(buildVersion) {
  // 例如 9462004 / 1000 取整后为 9462，即客户端 9.46.2
  return Number.isSafeInteger(buildVersion) && buildVersion > 0
    ? Math.floor(buildVersion / 1000) : null;
}

function isClientVersionAtLeast(buildVersion, minimumClientVersion) {
  const clientVersion = getClientVersion(buildVersion);
  return clientVersion !== null && clientVersion >= minimumClientVersion;
}

async function getMiniToolForClient(minimumClientVersion, methodNames) {
  const buildVersion = await getBuildVersion();
  if (!isClientVersionAtLeast(buildVersion, minimumClientVersion)) {
    console.warn("Capability unavailable: client version unknown or too old");
    return null;
  }
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || !methodNames.every((name) => typeof miniTool[name] === "function")) {
    console.warn("Capability unavailable: SDK or method missing");
    return null;
  }
  return miniTool;
}
```
