# setCloseRetentionEnabled 赞赏挽留开关

配置用户关闭小工具时的赞赏挽留开关。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-close-retention)

## 3.19 setCloseRetentionEnabled — 赞赏挽留开关

> [!NOTE]
> 💡 需要客户端 **9.53.3+**（iOS / Android），以 `9533`
> 作为最低客户端版本判断值，判断方式见 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)。
> 低于该版本时跳过赞赏挽留设置，保证核心功能可用。

赞赏挽留必须配合 [§3.18 赞赏](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-reward.md) 使用，无法单独使用。
开启后，用户关闭当前小工具容器时，客户端可拉起赞赏挽留，引导用户赞赏当前小工具。
接入前需先开通当前小工具的赞赏能力。此接口设置是否允许拉起赞赏挽留，开关默认 `false`，
重复设置以最后一次为准；状态仅属于当前容器，不跨容器或跨次打开保留，
容器关闭后释放，再次打开恢复默认值。

### 请求参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `enabled` | boolean | 是 | `true` 允许关闭容器时拉起赞赏挽留；`false` 关闭赞赏挽留。需配合赞赏使用，必须显式传入布尔值，不接受数字或字符串 |

### 成功返回

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `errMsg` | string | `setCloseRetentionEnabled:ok`；无额外业务数据 |

成功仅表示开关已更新；关闭容器时实际是否拉起赞赏挽留、后续赞赏流程及容器关闭由客户端处理。
设置 `enabled: true` 不会立即拉起赞赏挽留，也不会单独开通赞赏能力。

### 错误码

| errCode | 说明 |
| --- | --- |
| `10001` | 缺少 `enabled` 或值不是布尔类型 |
| `10002` | 当前调用上下文没有可用的小工具容器 |

其他客户端错误通过 `errCode` 与 `errMsg` 返回，遵循 [§3.1](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md) 的失败约定。

### 调用示例

```js
// 前提：当前小工具已开通赞赏能力，客户端版本为 9.53.3+
async function setCloseRetentionEnabled(enabled) {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.setCloseRetentionEnabled !== "function") {
    console.log("当前环境暂不支持赞赏挽留设置");
    return;
  }
  try {
    const result = await miniTool.setCloseRetentionEnabled({ enabled });
    console.log(result.errMsg); // "setCloseRetentionEnabled:ok"
  } catch (error) {
    console.log(error.errCode, error.errMsg);
  }
}

await setCloseRetentionEnabled(true);  // 允许用户关闭当前容器时拉起赞赏挽留
await setCloseRetentionEnabled(false); // 关闭当前容器的赞赏挽留
```

接入方应在客户端 9.53.3+ 调用并处理失败，方法存在不代表客户端已支持。
小工具 JSAPI 公共拦截规则仍由客户端执行。
