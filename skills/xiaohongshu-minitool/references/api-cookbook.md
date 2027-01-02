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
| 选材 `chooseMedia` | ≥ 9.59；`mediaTypes` 非空不重复（image/video/livePhoto）；`1 ≤ minSelectCount ≤ maxSelectCount ≤ 18`；`imageConfig` 与 `exportImageConfig` 互斥且 `maxWidth/maxHeight` 必须同时给；取消 = 10102，只选了一部分 = 90001，别当失败重试 | `platform-api-choose-media.md` |
| 图像处理（内测） | ≥ 9.56；每轮必须先 `prepareAlgorithm` 再 `runAlgorithm`（漏了报 17001），用完 `releaseAlgorithm`；输入只接受本地 `xhsfile://` 路径（网络地址/assetId/base64 报 17004），JPEG/PNG/WebP ≤ 12 MiB、边长 1–1536 px；产物只回内存数组，落盘要自己 `writeTempFile` | `platform-api-image-processing.md`、`image-creation-faq.md` |
| 好友榜（内测） | ≥ 9.61；`dataType` 只支持 `0`；`value` 是十进制字符串（±1,000,000，不收科学计数法），`display` ≤ 10 字且只是展示不参与排序；`rankType` 只有 week/month/all（**没有 day**）；同一实例不可重复拉起排行榜 | `platform-api-friend-rank.md` |
| 活动邀请（内测） | ≥ 9.61；`activityId` 是 1~10 位字母数字、区分大小写、保留前导零（`"001"` ≠ `"1"`）；`shareWithInvite` 只认 `status === "success"`，cancelled/unknown 都不算完成；每日最多 5 次（超了 15503）；同一次进入只有首次 `getShareEntryResult` 可能 `isNewUser: true` | `platform-api-invite.md` |

## 4. 新接口调用示例（选材 / 图像处理 / 好友榜 / 活动邀请）

四组接口都能被 `dev-mock.js` 在本地预览里模拟（`clientVersion: "current"` 即 9.62，全部挂载），
但真机行为仍以 `docs/official/` 为准。

**选材 `chooseMedia`**：先声明能选什么、能选几张，再读返回的临时文件句柄。

```js
const miniTool = await getMiniToolForClient(9590, ['chooseMedia']);
if (!miniTool) return { ok: false, reason: 'version' };      // 降级：用系统相册 / 提示升级

try {
  const res = await miniTool.chooseMedia({
    mediaTypes: ['image', 'video'],        // 非空、不重复、只能 image/video/livePhoto
    minSelectCount: 1,
    maxSelectCount: 9,                     // 1 ≤ min ≤ max ≤ 18，一张实况算一项
    guideText: '选 1~9 张，用于生成拼图'
  });
  // res.tempFiles: [{ assetId, tempFilePath: 'xhsfile://tmp/...', fileType, width, height, size, livePhotoStatus }]
  // 实况素材另带 liveVideoTempFilePath；尺寸/格式要自己按 fileType 判断
  return { ok: true, files: res.tempFiles };
} catch (err) {
  if (err.errCode === 10102) return { ok: false, reason: 'cancel' };   // 用户取消，不是错误，不重试不报错
  if (err.errCode === 90001) return { ok: false, reason: 'partial' };  // 结果为空或未全部导入，让用户重选
  return { ok: false, reason: 'fail', errCode: err.errCode };
}
```

**图像处理（内测）**：准备 → 运行 → 释放，三步缺一不可，`input.filePath` 只能是本地路径。

```js
async function analyze(algorithmId, filePath) {
  const miniTool = await getMiniToolForClient(9560, ['prepareAlgorithm', 'runAlgorithm', 'releaseAlgorithm']);
  if (!miniTool) return null;
  try {
    await miniTool.prepareAlgorithm({ algorithmId });                   // 未 prepare 直接 run 报 17001
    const res = await miniTool.runAlgorithm({ algorithmId, input: { filePath } }); // 网络地址/assetId 报 17004
    // res.outputs.data: { algorithm, inputWidth, inputHeight, outputCount, artifactWidth, artifactHeight,
    //                     artifactChannels, elapsedMs, contours | poses | faces | face3ds | meshes | pets }
    // res.outputs.artifact: Uint8Array（body/skin 有内容，pose/face/... 为空数组）
    return res.outputs;
  } catch (err) {
    if (err.errCode === 17002) return 'busy';        // 并发占用，稍后再试
    if (err.errCode === 17003) return 'unavailable'; // 该算法未开通
    if (err.errCode === 17005) return 'restage';     // 需要重新 prepare
    return null;
  } finally {
    await miniTool.releaseAlgorithm({ algorithmId }).catch(() => {});  // 释放失败不要吞掉业务结果，但要记录
  }
}
```

**好友榜（内测）**：先写自己的数值，再拉起排行榜；排行榜只能拉起一次。

```js
const miniTool = await getMiniToolForClient(9610, ['setImRankData', 'getImRankList']);
if (miniTool) {
  await miniTool.setImRankData({ dataType: 0, value: '12.5', display: '12.5 关' }); // value 必须是十进制字符串
  await miniTool.getImRankList({ dataType: 0, rankType: 'week', rankTitle: '本周闯关' }); // 同一实例不可再拉
}
```

**活动邀请（内测）**：分享只认 `status: "success"`，统计只读不自己加。

```js
const miniTool = await getMiniToolForClient(9610, ['shareWithInvite', 'getShareEntryResult', 'getMyInviteStats']);
if (miniTool) {
  const entry = await miniTool.getShareEntryResult();                 // { viaInvite, isNewUser, activityId? }
  if (entry.viaInvite && entry.isNewUser) renderWelcomeBonus();        // 同一次进入只有首次可能 true
  const res = await miniTool.shareWithInvite({ activityId: '001' })   // "001" ≠ "1"，保留前导零
    .catch((err) => ({ status: 'fail', errCode: err.errCode }));
  if (res.status === 'success') {                                      // cancelled / unknown 都不算完成
    const stats = await miniTool.getMyInviteStats({ activityId: '001' });
    renderInvitePanel(stats.inviteCount, stats.newInviteCount);        // 服务端口径，不要本地自增
  }
}
// 分享失败按 errCode 分流：15503 = 当日 5 次已用完（隐藏入口）；15502 = 无法发起（非全屏/上次未结束）
onShareFail = (err) => { if (err.errCode === 15503) hideInviteEntry(); };
```

## 5. 失败处理原则

1. **按 `errCode` 整数判断**，不要匹配 `errMsg` 文案。
2. 参数错误（10001 等）重试无意义；限频（2009）降频；未授权（1005/1006）隐藏入口并降级。
3. 读失败 ≠ 无数据：`items: []` / `data: ""` 才是“确实没有”，失败要保留现有状态并提示。
4. 不伪造成功：调用失败就不能给用户“已保存”的错觉。

## 5. 权限勾选（上传前必做）

上传时未勾选相机、麦克风、头像昵称等权限，运行时会被拦截（`notice-permission-check`，2026-12-22 起对已上线小工具同样生效）。用 `submitScore` 的必须勾「用户头像昵称授权」。
