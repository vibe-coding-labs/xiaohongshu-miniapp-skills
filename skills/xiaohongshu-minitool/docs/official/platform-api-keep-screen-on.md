# setKeepScreenOn 屏幕常亮

设置当前小工具的屏幕常亮，避免持续交互期间自动熄屏。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-keep-screen-on)

## 3.21 setKeepScreenOn — 屏幕常亮

> [!NOTE]
> 💡 屏幕常亮 API 需要客户端 **9.55+**（iOS / Android），可复用 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md) 的版本判断方式，
> 以 `9550` 作为最低客户端版本判断值。

通过 `window.xhs.miniTool` 上的 `setKeepScreenOn`
设置当前小工具的屏幕常亮。成功结果遵循 [§3.1](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md)，
只包含 `errMsg`，没有额外业务字段。

| API | 参数 | 结果与说明 |
| --- | --- | --- |
| `setKeepScreenOn({ keepScreenOn })` | `keepScreenOn` 必填 | `true` 申请常亮；`false` 撤销当前小工具的申请并恢复原值。 |

### 参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `keepScreenOn` | boolean | **是** | 必须传真正的布尔值，不接受 `null`、数字或字符串 |

```js
async function updateKeepScreenOn(keepScreenOn) {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.setKeepScreenOn !== "function") return;

  try {
    await miniTool.setKeepScreenOn({ keepScreenOn });
  } catch (err) {
    // 旧客户端或调用失败时不阻塞业务。
    console.log(err.errMsg || err.message, err.errCode);
  }
}

// 游戏开始时调用 updateKeepScreenOn(true)，结束时调用 updateKeepScreenOn(false)。
```

- 仅在需要防止自动熄屏的持续交互场景使用（如游戏进行中），结束后及时传 `false` 撤销；用户主动锁屏仍按系统行为执行。
- PC 模拟器只返回成功，不实际保持屏幕常亮；真机效果以客户端能力为准。
- 失败错误码：`10001` 参数非法、`10002` 当前客户端不支持、`10102` 会话失效或关闭、`90001` 内部异常。
