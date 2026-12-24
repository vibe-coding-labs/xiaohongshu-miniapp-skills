# 振动反馈

调用短振动或长振动反馈。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-vibrate)

## 3.13 振动反馈

> `vibrateShort` / `vibrateLong` 需要客户端 **9.50+**，
> 以 `9500` 作为最低客户端版本判断，方法见 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)。

通过 `vibrateShort` / `vibrateLong` 提供触感反馈。
两者均为异步调用，遵循 [§3.1](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md)；成功结果无额外业务字段。

### 短振动与长振动

| API | 参数 | 成功含义 |
| --- | --- | --- |
| `vibrateShort({ type })` | `type` 必填，指定短振动强度 | 已触发反馈，不表示振动已经结束 |
| `vibrateLong(options?)` | 无 | 已触发反馈，不表示振动已经结束 |

### 短振动参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `type` | string | **是** | `heavy` 重 / `medium` 中 / `light` 轻；无默认值 |

### 调用示例

```js
async function shortFeedback() {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.vibrateShort !== "function") return;

  try {
    await miniTool.vibrateShort({ type: "medium" });
    // 调用成功不表示振动已经结束。
  } catch (err) {
    console.log(err.errMsg || err.message);
  }
}

async function longFeedback() {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.vibrateLong !== "function") return;

  try {
    await miniTool.vibrateLong();
    // 调用成功不表示振动已经结束。
  } catch (err) {
    console.log(err.errMsg || err.message);
  }
}

// 短振、长振分别由相应的用户交互调用 shortFeedback() / longFeedback()。
```

### 使用限制

- 无需申请运行时系统权限，建议结合用户交互使用并避免高频触发。
- 无马达或系统关闭触感反馈时，调用可能成功但无体感；不同强度的实际效果也受设备影响。
- 不支持自定义时长、波形或数值强度，长振动不承诺精确持续时长。
