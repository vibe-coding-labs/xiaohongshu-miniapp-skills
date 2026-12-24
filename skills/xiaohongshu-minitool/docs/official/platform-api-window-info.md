# getWindowInfo 获取窗口信息

读取窗口尺寸、安全区域和客户端环境信息。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-window-info)

## 3.11 getWindowInfo — 获取窗口信息

> [!NOTE]
> 💡 需要客户端 **9.49+**，以 `9490` 作为最低客户端版本判断，方法见
> [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)。
> **只有客户端达到 9.55（版本值 `9550`）且当前小工具使用胶囊新容器，
> 才会返回 `menuButtons.capsule`。** 布局时请使用实际返回的按钮矩形。
> 
> **iOS 和 Android 客户端（9.55+）使用胶囊新容器时，均默认禁用从左边缘侧滑关闭小工具的手势。**
> 禁用时，`getWindowInfo()` 返回的 `gestureArea` 是各字段均为
> `0` 的矩形。页面无需为该手势预留左侧空间，顶部仍按 `menuButtons.capsule` 避让。

获取容器当前的窗口尺寸、安全区和顶部按钮位置，用于页面布局与原生按钮避让。

调用：`getWindowInfo(options?)`。参数：无。
这是**异步接口**，Promise / 回调与通用结果遵循 [§3.1](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md)。

### 成功结果

> [!NOTE]
> 尺寸与坐标使用**逻辑像素**（Android 为 dp，iOS 为 pt），保留小数。
> `pixelRatio` 是无单位的像素比。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `pixelRatio` | number | 设备像素比 DPR，无单位 |
| `screenWidth` / `screenHeight` | number | 屏幕或当前承载窗口的逻辑宽高；分屏、折叠屏下不能假定为整块物理屏尺寸 |
| `windowWidth` / `windowHeight` | number | 容器实际页面视口的逻辑宽高 |
| `statusBarHeight` | number | 状态栏的逻辑高度 |
| `screenTop` | number | 容器顶部相对所在屏幕或承载窗口原点的 y 坐标 |
| `safeArea` | object | 系统安全区域矩形，结构见下文；顶部按钮的遮挡区域需结合 `menuButtons` 单独避让 |
| `gestureArea` | object | 容器的左边缘侧滑关闭热区。iOS 和 Android 客户端（9.55+）使用胶囊新容器时均默认禁用该手势，此时返回 `{ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }`。使用独立按钮的容器时，请按实际返回的热区矩形布局。 |
| `menuButtons` | object | 顶部按钮避让信息，始终存在。包含 `back` / `me` / `share`；客户端 9.55+ 的胶囊容器还提供 `capsule`，各字段说明见下表 |

矩形对象包含 `left` / `top` / `right` /
`bottom` / `width` / `height`，
均为 number，使用上述逻辑像素单位。`safeArea`、`gestureArea` 和按钮矩形均使用
**容器坐标系**，以容器左上角为原点。`right` /
`bottom` 表示坐标，满足 `left + width = right`、
`top + height = bottom`。

### 顶部按钮与胶囊避让

胶囊包含“更多”和“关闭”两个操作，`capsule` 描述**整个胶囊**的位置和大小。
页面标题、操作按钮等交互内容应避开完整胶囊区域。

| menuButtons 字段 | 类型 | 说明 |
| --- | --- | --- |
| `capsule` | object \| null（可选） | 客户端 9.55+ 支持。胶囊容器返回完整胶囊矩形；胶囊不可见、尚未布局或当前无法取得有效度量时为 `null`。使用独立按钮的容器仅返回 `back`、`me` 和 `share` |
| `back` | object \| null | 返回按钮矩形；不可见时为 `null`。胶囊容器中为 `null` |
| `me` | object \| null | 作者按钮矩形；不可见时为 `null`。胶囊容器中为 `null` |
| `share` | object \| null | 分享按钮矩形；不可见时为 `null`。胶囊容器中为 `null` |

优先使用有效的 `capsule` 矩形；没有有效胶囊矩形时，按实际返回的
`back` / `me` / `share` 矩形避让。
`safeArea.top` 与胶囊的 `bottom` 都是容器内坐标，
将内容整体放在胶囊下方时取两者的较大值，无需再叠加 `statusBarHeight`。

### 顶部避让示例

以下示例为 `.page-content` 设置顶部留白，让内容从系统安全区与可见顶部按钮下方开始。
`8px` 是页面自行设置的内容间距，按钮尺寸和位置使用接口实测值。

```css
.page-content {
  padding-top: var(--content-top, 0px);
}
```

```js
async function readWindowInfo() {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.getWindowInfo !== "function") return;

  try {
    const info = await miniTool.getWindowInfo();
    console.log("容器逻辑尺寸", info.windowWidth, info.windowHeight);
    console.log("安全区域", info.safeArea);

    const menuButtons = info.menuButtons || {};
    const capsule = menuButtons.capsule;
    const isVisibleRect = (rect) => rect && rect.width > 0 && rect.height > 0;
    const buttonRects = isVisibleRect(capsule)
      ? [capsule]
      : [menuButtons.back, menuButtons.me, menuButtons.share].filter(isVisibleRect);
    const contentTop = buttonRects.reduce(
      (top, rect) => Math.max(top, rect.bottom),
      info.safeArea.top,
    );
    document.documentElement.style.setProperty("--content-top", `${contentTop + 8}px`);
    return info;
  } catch (err) {
    console.log(err.errMsg || err.message);
  }
}

readWindowInfo();
```

- 按返回的容器尺寸和矩形布局，避免硬编码状态栏高度、安全区或按钮位置。
- 读取 `capsule` 前检查字段是否存在；仅对非空且宽高大于 0 的按钮矩形做避让。
- 启动参数中的 `launchOptions.miniToolEnv.windowInfo`（若提供）与本接口的窗口信息结构一致，可用于首帧布局。它是启动时快照，按钮可能尚未完成布局；页面布局完成后可调用本接口获取实测值。
- 接口返回调用时的快照；窗口形态、尺寸或顶部按钮可见性变化后，需要最新值时再次调用。
