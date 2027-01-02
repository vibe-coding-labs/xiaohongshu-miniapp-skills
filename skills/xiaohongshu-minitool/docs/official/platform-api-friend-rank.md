# 好友榜（内测）

上报本人成绩、打开平台标准好友榜；目前仅向部分白名单作者开放。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-friend-rank)

## 3.16.1 好友榜（内测）

> **好友榜目前处于内测阶段，仅向部分作者通过白名单开放，尚未全量开放。**

好友榜是平台提供的标准榜单。开发者通过 `setImRankData` 上报本人成绩，通过 `getImRankList` 唤起平台榜单半层。平台展示当前互关好友的成绩、排名并提供站内分享。好友榜与普通排行榜是独立能力。

> iOS / Android 9.61+ 为客户端最低准入版本；9.61 第一阶段仅验证 SDK、容器唤起、分享与权限灰度，9.62 第二阶段接入真实成绩与完整好友榜，具体开放以客户端能力开关和实际授权为准。鸿蒙暂未确认支持。

调用前按客户端版本判断逐级检查 `window.xhs.miniTool` 和对应方法，并处理调用失败。写分不触发授权弹窗；展示榜单需登录、能力开通及 `friendScore` 授权，首次由玩家主动点击入口时发起授权。未授权或撤权后，不展示该用户的成绩；拒绝授权或能力不可用时允许玩家继续游戏。

普通排行榜请参见 [排行榜](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-leaderboard.md)。

### 提交成绩：setImRankData

游戏结算时调用。服务端确认写入后才返回成功。

| 参数 | 类型 | 默认值 | 必填 | 说明 |
| --- | --- | --- | --- | --- |
| `dataType` | number | — | 是 | 固定传数字 `0`，即便使用 display 也保持为 0。 |
| `value` | string | — | 是 | 十进制数值字符串，范围 [-1000000, 1000000]（含两端），支持负数、小数，不接受科学计数法。按数值排序。 |
| `display` | string | 空串 | 否 | 纯文本展示文案，如“黄金”；非空时优先展示文案，仍按 value 排序；省略或空串时显示数值。 |
| `success` | function | — | 否 | 写入成功回调。 |
| `fail` | function | — | 否 | 调用失败回调。 |
| `complete` | function | — | 否 | 调用结束回调，成功或失败后均执行。 |

#### 提交成绩

```js
// 游戏结算时调用，写分不弹授权窗。
async function onGameEnd() {
  try {
    await window.xhs.miniTool.setImRankData({
      dataType: 0,
      value: "150.5",
      display: "黄金" // 可省略
    });
  } catch (error) {
    showError(error.errCode, error.errMsg);
  }
}
```

### 打开好友榜：getImRankList

绑定到玩家主动点击榜单入口的事件。平台半层首次可交互时返回成功；同一运行实例不可重复拉起榜单。

| 参数 | 类型 | 默认值 | 必填 | 说明 |
| --- | --- | --- | --- | --- |
| `dataType` | number | — | 是 | 固定为 `0`，与提交成绩一致。 |
| `rankType` | string | — | 是 | `week`（本周）、`month`（本月）、`all`（不限时间）；不支持 day。all 仍仅展示本游戏的好友榜。各入口使用同一周期，半层内不切换周期。 |
| `relationType` | string | `friend` | 否 | 仅支持 `friend`，即当前互关好友，省略时默认 friend。 |
| `rankTitle` | string | 好友排行榜 | 否 | 半层标题，纯文本，最多 10 个字。 |
| `suffix` | string | 空串 | 否 | 纯文本数值后缀，最多 2 个字，如“分”或“关”。成绩带非空 display 时不拼接后缀。 |
| `success` | function | — | 否 | 半层首次可交互时回调，仅返回调用状态。 |
| `fail` | function | — | 否 | 调用失败回调。 |
| `complete` | function | — | 否 | 调用结束回调，成功或失败后均执行。 |

#### 拉起平台榜单

```js
// 绑定到玩家的点击事件。
function onRankButtonClick() {
  window.xhs.miniTool.getImRankList({
    dataType: 0,
    rankType: "week", // 也支持 month、all
    relationType: "friend", // 可省略
    rankTitle: "好友排行榜", // 可省略
    suffix: "分",
    success({ errMsg }) {
      // 半层已就绪，只有调用状态。
      console.log(errMsg); // getImRankList:ok
    },
    fail({ errCode, errMsg }) {
      showError(errCode, errMsg);
    }
  });
}
```

示例中的 `showError` 是游戏自行实现的错误提示函数。上述成绩显示为“黄金”；省略 display 时则显示“150.5分”。应用应在调用前检查版本和 API 是否存在。

### 回调与返回值

两个 API 同时支持 Promise 和回调：未传入任何回调时返回 Promise；传入任一回调时返回 undefined。每次调用只结算一次，回调模式下先执行 success 或 fail，再执行 complete（如有）。

| 场景 | 结果对象 | 说明 |
| --- | --- | --- |
| setImRankData 成功 | `{ errMsg: "setImRankData:ok" }` | 服务端已接受写入，不返回成绩明细。 |
| getImRankList 成功 | `{ errMsg: "getImRankList:ok" }` | 半层首次可交互，不返回好友、排名或榜单数据；之后刷新、分享、关闭不会再次触发回调。 |
| 失败 | `{ errMsg: string, errCode?: number }` | errMsg 以“方法名:fail”开头，可附带错误码。 |
| complete | 与本次 success 或 fail 相同的结果对象 | 只在回调模式下、成功或失败之后执行。 |

### 错误处理

接入时使用 errMsg 和可选 errCode；其他错误码不沿用普通排行榜的固定错误码表。

| 失败场景 | 错误码 | 处理方式 |
| --- | --- | --- |
| 参数错误 | `10001` | 缺少必填参数、类型或范围非法、使用未开放字段；修正参数后再调用。 |
| 能力 / 登录 / 授权 | 按实际返回 errMsg / 可选 errCode | 客户端版本、能力开关、登录或授权不满足时按失败处理，保留游戏核心流程。 |
| 重复拉起 | 按实际返回 errMsg / 可选 errCode | 同一实例已有有效榜单时不重复打开。 |
| 网络 / 业务错误 / 加载失败 / 超时 | 按实际返回 errMsg / 可选 errCode | 提示失败，允许用户稍后重试；不要密集重复上报或拉起。 |

### 成绩策略与使用限制

- 好友榜使用独立成绩数据，不直接复用普通排行榜 submitScore 的历史最高分机制。按游戏计分设计决定何时上报；若要展示周期最优成绩，只在刷新本周期纪录时上报，新周期首局仍需上报。
- value 用于数值排序、display 只用于展示。如果玩法“越小越好”（如耗时），请先换算成“数值越大代表成绩越好”的分数，同一榜单保持计分单位一致。
- 目前仅支持 dataType=0、relationType=friend、rankType=week/month/all，不开放 priority、zoneId、extra 等字段；不传入用户身份、任意模板或路由。
- 平台处理榜单展示、刷新及站内分享。公开 API 仅返回调用状态，不向小工具返回好友关系、昵称头像、榜单数组、本人排名或榜单像素，不支持开放域自定义绘制。
