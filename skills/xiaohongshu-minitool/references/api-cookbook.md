# API 接入规范（`window.xhs.miniTool`）

所有平台能力的统一接入套路。原始规则见 `docs/official/platform-api-convention.md`、`docs/official/platform-api-version.md`。

## 1. 三件套守卫（每个能力都用）

```js
// 1) 同步读取版本，失败再异步 getLaunchOptions；两层都失败 = 版本未知
function readBuildVersion(launchOptions) {
  const miniToolEnv = launchOptions && launchOptions.miniToolEnv;
  const value = miniToolEnv && miniToolEnv.buildVersion;
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (!/^[1-9]\d{6,}$/.test(String(value))) return null;
  const version = Number(value);
  return Number.isSafeInteger(version) ? version : null;
}

function getClientVersion(buildVersion) {
  return Number.isSafeInteger(buildVersion) && buildVersion > 0
    ? Math.floor(buildVersion / 1000) : null;
}

function isClientVersionAtLeast(buildVersion, minimumClientVersion) {
  const clientVersion = getClientVersion(buildVersion);
  return clientVersion !== null && clientVersion >= minimumClientVersion;
}

async function getMiniToolForClient(minimumClientVersion, methodNames) {
  const buildVersion = await getBuildVersion();           // 见官方 §3.6 完整实现
  if (!isClientVersionAtLeast(buildVersion, minimumClientVersion)) return null;
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || !methodNames.every((name) => typeof miniTool[name] === "function")) return null;
  return miniTool;
}
```

三级判空：`window.xhs.miniTool` → 版本达标 → 方法存在。**版本未知一律当不可用**，不要“猜低版本”去走浏览器存储等兼容路径。

## 2. 调用形态

```js
try {
  const res = await miniTool.someApi({ /* 只传文档声明的字段 */ });
  // res.errMsg === "someApi:ok"，业务字段按各自文档读
} catch (err) {
  // err = { errMsg: "someApi:fail ...", errCode? }，errCode 是整数，按文档错误码表处理
}
```

- 文档说“表中未声明的字段不要传”——不要加自定义字段。
- 事件监听类（如 `onGyroscopeChange`）同步返回 `undefined`，不接 `success/fail`，非法回调抛 `TypeError`。

## 3. 按能力族的注意事项

| 能力 | 要点 | 详见 |
| --- | --- | --- |
| Storage | ≥ 9.46.0；`data` 必须 JSON 字符串；单 key ≤ 1 MB、合计 ≤ 10 MB；iOS 不存在 key 返回 `data: ""` | `platform-api-storage.md` |
| 文件系统 | ≥ 9.49；根路径 `launchOptions.miniToolEnv.userDataPath`，只拼相对路径；分片大小取 `getFileStorageInfo` | `platform-api-file-system.md` |
| 云存储 | ≥ 9.51；`content` 必须是对象；update 是整行覆盖；批量 ≤ 100、单条 ≤ 64KB；UNKNOWN 用 query 对账、禁止重发 | `platform-api-cloud-storage.md` |
| 排行榜 | ≥ 9.51；分数 ±1,000,000；`getMyRank` 先判 `status`；2002 是“未就绪”不是空榜；需勾选「用户头像昵称授权」 | `platform-api-leaderboard.md` |
| 相册保存 | ≥ 9.42（单图）/ 9.56（Live Photo）；必须用户点击触发；只接受 `data:` 或本地路径 | `platform-api-save-image.md`、`platform-api-save-media.md` |
| `writeTempFile` | 只支持 png/jpeg/webp/gif/mp4；临时文件即用即弃，不要持久化路径 | `platform-api-write-temp-file.md` |
| `postNote` | 成功只代表发布页被唤起、用户点了发布，不代表审核通过 | `platform-api-post-note.md` |
| `share` | ≥ 9.53；仅全屏容器；每人每天每工具最多 10 次 | `platform-api-share.md` |
| `interactionOpenApi` | ≥ 9.49；仅图片；媒体必须是本地文件句柄 | `platform-api-interaction.md` |
| `getWindowInfo` | ≥ 9.49；胶囊 `capsule` 需 9.55+；优先用实测矩形避让 | `platform-api-window-info.md` |
| AI 文本生成 | 发布时勾选「AI 对话」（全量开放，无需申请）；`AI_NOT_ALLOWED` / `AI_QUOTA_EXCEEDED`（每日额度有限）/ `AI_CONTENT_BLOCKED`；`choices` 可能为空 | `platform-api-ai.md` |
| 陀螺仪 | ≥ 9.50；先监听后采集；后台自动暂停、回前台续采；卸载时主动 stop + off | `platform-api-gyroscope.md` |
| 屏幕常亮 | ≥ 9.55；只在持续交互（游戏）期间 `true`，结束 `false` | `platform-api-keep-screen-on.md` |
| 赞赏/挽留 | ≥ 9.53.3；挽留必须配合赞赏，开关是布尔值且只在当前容器有效 | `platform-api-reward.md`、`platform-api-close-retention.md` |

## 4. 失败处理原则

1. **按 `errCode` 整数判断**，不要匹配 `errMsg` 文案。
2. 参数错误（10001 等）重试无意义；限频（2009）降频；未授权（1005/1006）隐藏入口并降级。
3. 读失败 ≠ 无数据：`items: []` / `data: ""` 才是“确实没有”，失败要保留现有状态并提示。
4. 不伪造成功：调用失败就不能给用户“已保存”的错觉。

## 5. 权限勾选（上传前必做）

上传时未勾选相机、麦克风、头像昵称等权限，运行时会被拦截（`notice-permission-check`，2026-12-22 起对已上线小工具同样生效）。用 `submitScore` 的必须勾「用户头像昵称授权」。
