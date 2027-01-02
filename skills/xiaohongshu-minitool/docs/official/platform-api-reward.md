# rewardAuthor 赞赏

在符合条件的场景中发起赞赏。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-reward)

## 3.18 rewardAuthor — 赞赏

> [!NOTE]
> 💡 需要客户端 **9.53.3+**（iOS / Android），以 `9533`
> 作为最低客户端版本判断值，判断方式见 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)。
> 低于该版本时隐藏赞赏入口。

调起当前小工具的赞赏流程。赞赏对象由客户端根据当前小工具上下文确定，
赞赏开关校验、面板、协议、充值支付与平台频控由客户端处理。
如需在用户关闭小工具时拉起赞赏挽留，可配合 [§3.19 赞赏挽留开关](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-close-retention.md) 使用。

### 请求参数

无业务参数，直接调用 `rewardAuthor()`；
也可仅传入通用回调 `success` / `fail` / `complete`
（见 [§3.1](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md)）。

### 成功返回

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `errMsg` | string | `rewardAuthor:ok`；无额外业务数据 |

成功结果不包含赞赏金额或是否支付等业务字段，不应据此判断实际支付金额。

### 调用示例

```js
// 在用户点击赞赏入口时调用
async function rewardAuthor() {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.rewardAuthor !== "function") {
    console.log("当前环境暂不支持赞赏");
    return;
  }
  try {
    const result = await miniTool.rewardAuthor();
    console.log(result.errMsg); // "rewardAuthor:ok"
  } catch (error) {
    console.log(error.errCode, error.errMsg);
  }
}
```

> **入口展示与兼容**：接入方应在展示自定义入口前通过发布配置查询赞赏开关，
> 并仅在客户端 9.53.3+ 展示入口。SDK 方法存在不代表客户端已支持；
> 旧客户端静默忽略未知事件时，调用可能持续等待。
> 客户端兼容与失败降级由小工具开发者处理，应保证核心功能可用，
> 并分别验证 Android / iOS 支持与不支持的场景。
