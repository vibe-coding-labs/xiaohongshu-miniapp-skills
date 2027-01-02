# 活动邀请分享（内测）

内测能力。通过 shareWithInvite 发起活动邀请，用 getShareEntryResult 判断好友是否受邀进入，用 getMyInviteStats 查询累计邀请人数和新人数。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-invite)

## 3.22 活动邀请分享（内测）

> [!NOTE]
> **活动邀请分享目前处于内测，仅对已开通的小工具开放。** 以下三个接口要求分享者和受邀好友均使用小红书 iOS / Android 客户端 9.61.0 或以上版本。低版本可能无法识别邀请，请在活动页提示用户升级，并保留正常使用入口。

例如，你在新活动中向群聊分享了一张卡片。两位好友通过卡片进入小工具，一位首次使用，另一位用过这个小工具。统计更新后，你会看到累计邀请 2 人，其中新人 1 人。好友重复打开同一张卡片，人数保持不变。

| 调用时机 | 接口 | 可以判断什么 |
| --- | --- | --- |
| 分享者点击邀请按钮 | `shareWithInvite` | 本次分享动作是否完成 |
| 好友打开小工具 | `getShareEntryResult` | 本次是否受邀进入、所属活动、是否为小工具新人 |
| 分享者进入活动页或回到前台 | `getMyInviteStats` | 本人在该活动累计邀请了多少人，其中有多少新人 |

仅分享卡片或图片时使用[普通分享](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-share.md)。普通分享的成功回调包含用户取消的情况，不能作为活动发奖依据。

### 接入准备

- **设置活动 ID。** 开发者为每期活动指定一个 `activityId`，同一期的所有用户共用。传入由 1～10 位英文字母或数字组成的字符串，区分大小写，保留前导零。例如 `"001"` 和 `"1"` 分别统计。发起邀请和查询进度时必须传入完全相同的值。
- **安排邀请入口。** 在独立活动页或结算页提供可选按钮，在按钮附近清晰展示参与步骤、奖励条件和奖励内容。奖励由开发者发放，只能作为额外加成。不得在关卡入口或卡点弹窗要求分享，也不得以邀请人数限制继续使用或通关。违规可能导致分享能力被停用或作品下架。
- **检查版本和接口。** 通过 `window.xhs.miniTool` 调用，支持 [Promise 和回调](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md)。以下示例复用[客户端版本判断](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)中的 `getMiniToolForClient`，最低版本判断值为 `9610`。

### shareWithInvite 发起邀请

用户登录后，在全屏模式下点击邀请按钮时调用 `shareWithInvite({ activityId })`。唯一必填参数是活动 ID。分享面板提供私信、群聊、复制链接等选项，具体渠道以面板为准。请在邀请流程结束后再启用邀请按钮。

按北京时间计算，同一用户在同一小工具中**每天最多完成 5 次活动分享**，所有活动、渠道和设备共用该额度。达到上限后，当天再次发起邀请会失败。

Promise 成功返回或触发 `success` 回调时，读取字符串字段 `status`。

| status | 含义 |
| --- | --- |
| `success` | 客户端已确认分享动作完成。仅凭此结果无法判断好友是否收到或打开邀请 |
| `cancelled` | 用户取消了分享 |
| `unknown` | 无法确认分享结果 |

仅 `status === "success"` 可用于判断分享动作完成。好友打开邀请后不会再次触发这次调用的回调。按邀请人数发奖时，请查询累计进度。

```js
async function inviteFriend() {
  const miniTool = await getMiniToolForClient(9610, ["shareWithInvite"]);
  if (!miniTool) return;
  try {
    const { status } = await miniTool.shareWithInvite({ activityId: "001" });
    if (status === "success") console.log("分享动作已完成");
    if (status === "unknown") console.log("暂时无法确认分享结果");
  } catch (error) {
    if (error.errCode === 15503) {
      console.log("今日分享次数已达上限，请明天再试");
      return;
    }
    console.warn("发起邀请失败", error.errCode, error.errMsg);
  }
}
```

### getShareEntryResult 读取本次进入结果

在小工具启动时调用 `getShareEntryResult()`，无需传入活动 ID。接口会等待本次邀请判定完成。以下以活动 `"001"` 为例。

| 进入方式 | viaInvite（boolean） | isNewUser（boolean） | activityId（string） |
| --- | --- | --- | --- |
| 受邀进入，首次使用该小工具 | `true` | `true` | `"001"` |
| 受邀进入，已使用过该小工具或重复打开邀请 | `true` | `false` | `"001"` |
| 普通进入或打开自己的邀请 | `false` | `false` | 省略 |

**同一次进入中，只有首次成功读取才可能返回 `isNewUser: true`。** 再次查询时，`isNewUser` 为 `false`，其余字段保持不变。建议在启动时读取一次，各页面通过 `await inviteEntry` 共用结果。再次进入小工具时重新判定。重复打开邀请也可能返回 `viaInvite: true`，请勿据此重复发奖。

```js
async function readInviteEntry() {
  const miniTool = await getMiniToolForClient(9610, ["getShareEntryResult"]);
  if (!miniTool) return;
  try {
    const entry = await miniTool.getShareEntryResult();
    if (entry.viaInvite && entry.activityId === "001" && entry.isNewUser) {
      console.log("本期受邀新人");
    }
    return entry;
  } catch (error) {
    console.warn("无法确认本次邀请", error.errCode, error.errMsg);
  }
}

const inviteEntry = readInviteEntry();
```

### getMyInviteStats 查询本人邀请进度

分享者进入活动页或回到前台时，调用 `getMyInviteStats({ activityId })`，传入必填的活动 ID。接口返回当前登录用户在当前小工具、指定活动下的累计人数。

| 字段 | 类型 | 统计规则 |
| --- | --- | --- |
| `inviteCount` | number | 包含新老用户。同一活动中，同一好友通过你的邀请多次进入，只计 1 人 |
| `newInviteCount` | number | 上述人数中的小工具新人。同一用户在同一小工具中最多计为新人 1 次，计入首次邀请其进入的分享者名下 |

统计会有延迟，好友刚进入时可能仍显示上次的进度。没有记录时两项都为 `0`。每次查询用返回值更新进度，避免重复累加。阶梯奖励按用户、活动和档位记录领取状态，避免重复发奖。

```js
async function refreshInviteProgress() {
  const miniTool = await getMiniToolForClient(9610, ["getMyInviteStats"]);
  if (!miniTool) return;
  try {
    const stats = await miniTool.getMyInviteStats({ activityId: "001" });
    console.log("累计邀请", stats.inviteCount, "其中新人", stats.newInviteCount);
  } catch (error) {
    console.warn("进度更新失败，保留上次结果", error.errCode, error.errMsg);
  }
}
```

### 失败处理

调用失败时，Promise 会被拒绝，回调模式触发 `fail`。通过 `errCode` 和 `errMsg` 查看原因。

- `10001` 表示参数错误，请核对 `activityId` 的类型、长度和字符范围。
- `15502` 表示无法发起分享，请确认当前处于全屏模式且上一次分享流程已结束。
- `15503` 表示达到当日分享上限，提示用户次日再试。
- 邀请判定失败或超时时，允许用户继续使用小工具，避免自行判定新人资格。
