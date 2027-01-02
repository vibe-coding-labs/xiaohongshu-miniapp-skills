# share 分享

分享小工具内容并处理不同分享结果。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-share)

## 3.17 share — 分享

> 分享 API 需要客户端 **9.53+**，可复用 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md) 的版本判断方式，
> 以 `9530` 作为最低客户端版本判断值；仅全屏容器可用。

分享当前小工具卡片或小工具生成的指定图片。小工具身份由容器提供，无需传入工具 ID。
调用遵循 [§3.1](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md) 的 Promise / 回调约定。

需要判断分享动作是否完成、识别受邀新人或统计邀请人数时，请使用[活动邀请分享（内测）](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-invite.md)。

### 参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `type` | string | 是 | `card` 分享小工具卡片；`image` 分享指定图片 |
| `image_resource` | string | `type=image` 时必填 | 当前小工具可读的 `xhsfile://tmp/…`、`xhsfile://usr/…`，或完整的 PNG / JPEG / WebP / GIF Base64 图片 Data URI |

不支持 HTTP / HTTPS、`blob:`、`file://`、设备绝对路径或裸 Base64。

### 图片大小

iOS / Android 普通小工具的源码默认图片上限均为 **10 MiB（10,485,760 字节）**，可配置；本地文件按实际字节，Data URI 按 Base64 解码后的字节计。

Android 还检查完整 Data URI 字符串长度（默认最多 13,977,518 个字符）及总像素（最多 4,000 万）。正好 10 MiB 的 PNG 编成 Data URI 会超过默认字符串长度限制。临近上限优先传已有文件句柄；图片过大先缩小尺寸或压缩，再由用户主动重试。实际以客户端配置和回执为准。

### 调用示例

在用户点击按钮时调用；图片示例使用 Canvas 导出的 PNG，使用前按上文检查大小和尺寸，临近上限优先传已有文件句柄：

```js
async function shareMiniTool(options) {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.share !== "function") {
    console.log("请在支持分享功能的小红书 App 中打开");
    return;
  }
  try {
    await miniTool.share(options);
    // 分享任务已启动或用户取消，不代表消息已送达。
  } catch (err) {
    console.error("无法发起分享", err.errCode, err.errMsg);
  }
}

document.getElementById("shareCardButton").addEventListener("click", function () {
  shareMiniTool({ type: "card" });
});

document.getElementById("shareImageButton").addEventListener("click", function () {
  const canvas = document.getElementById("resultCanvas");
  shareMiniTool({
    type: "image",
    image_resource: canvas.toDataURL("image/png"),
  });
});
```

### 错误码

失败时 reject / 触发 `fail`，通过 `errCode` 判断错误类型：

| errCode | 说明 |
| --- | --- |
| `10001` | 参数错误，如 `type` 缺失或非法，或图片模式未传入字符串类型的 `image_resource` |
| `15501` | 图片解析、格式、文件、路径权限或大小校验失败 |
| `15502` | 面板展示 / 本地分发失败、模拟器不支持、非全屏容器调用，或分享流程尚未结束时重复调用 |
| `15503` | 达到分享频次上限，或频控记录校验失败 |

### 注意事项

- 仅全屏容器可用；半屏调用不会展示分享面板。分享流程尚未结束时避免重复调用。
- `type=image` 的指定图片仅用于站内私信；站外渠道使用当前小工具页面截图生成的 H5 海报，不使用 `image_resource`。
- 正式环境按设备本地自然日，同一用户、同一小工具最多拉起 10 次分享。
- 取消分享也可能消耗次数并返回 `share:ok`，不代表消息送达或用户完成分享。不要根据回执发放以送达为条件的业务奖励。
