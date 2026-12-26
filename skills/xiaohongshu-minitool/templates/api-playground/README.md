# api-playground — 平台能力试验台

一个「点一下就知道这台设备/这个版本能不能用某项能力」的小工具。零依赖、零构建。

## 适用场景

- 开发早期确认目标客户端到底支持哪些 API（真机上跑一遍最准）
- 给运营/评审演示各项能力的实际效果
- 当作「平台能力调用范例」抄代码

## 覆盖的能力与门槛

| 卡片 | API | 最低客户端 |
| --- | --- | --- |
| 获取窗口信息 | `getWindowInfo` | 9.49（`9490`）；胶囊布局信息 9.55（`9550`） |
| Storage 本地缓存 | `setStorage` / `getStorage` / `getStorageInfo` / `removeStorage` | 9.46（`9460`） |
| 保存图片到相册 | `saveImageToPhotosAlbum` | 9.42（`9420`） |
| 分享小工具 | `share` | 9.53（`9530`） |
| 发布笔记 | `postNote` | 9.42 保守门槛（文档未注明，仍逐项判方法存在） |
| 单次定位 | `getLocation` | 9.49（`9490`） |
| 短振动 | `vibrateShort` | 9.50（`9500`） |
| AI 文本生成 | `window.xhs.AI.createModel().generateText()` | 发布时勾选「AI 对话」；未勾选返回 `AI_NOT_ALLOWED` |

页面顶部会显示当前客户端版本、容器尺寸、安全区；每张卡的徽标会变成「需 9.49 · 当前 9.42」「方法缺失」「版本未知 · 不可用」等具体原因，按钮随之禁用或启用。

## 本地预览（带 Mock）

```sh
node scripts/dev-server.mjs --dir templates/api-playground
# 默认按 9.57 预览：所有卡片可用
# 看低版本降级：--client-version 9.42.0（窗口/Storage/分享/定位/振动 应禁用）
# 看版本未知：  --client-version unknown（全部禁用，提示版本未知）
# 看失败注入：  --fail share --fail-code share=10001
# 看 AI 失败注入：--fail AI
```

## 改配置

- 能力表在 `playground.js` 的 `CAPABILITIES` 数组：加一项就写 `title / minVersion / methods / note / run`。
- 新增能力的版本号**必须**来自对应官方文档「最低支持客户端」，不要凭感觉写；拿不准就写保守值并注明。
- 每项的 `run` 里统一使用 `platform.getMiniToolForClient()` 守卫，失败信息用 `describeError()` 展示 `errCode`。

## 打包

```sh
node scripts/lint-h5.mjs --dir templates/api-playground
node scripts/pack.mjs --dir templates/api-playground --out ./playground.zip
```

## 说明

- 这个模板本身可以上线，但注意：**AI 文本生成要在发布时勾选「AI 对话」**，对外发布的版本里请把 AI 卡片按可用性隐藏或做好降级提示。
- 「运行」按钮里的调用都由用户点击触发，符合媒体保存 / 分享等能力的手势要求。
