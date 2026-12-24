# 离线 H5 改写规范

将已有页面按容器约束改写，保留核心业务流程并验收。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-rewrite)

## 改写前

1. 记录原 H5 的主要操作、关键数据、入口和资源来源。改写后用相同输入检查核心流程，保留原有业务逻辑。
2. 手动上传时，复制创服上传页当次的完整改写口令。口令固定 Skill 版本时，用指定制品。第三方 Agent 接入和授权见 [Agent 接入](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/agent-setup.md)。
3. 确认目标客户端和最低版本，读取 [兼容性](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-compatibility.md)、[资源加载](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading.md)、[禁用能力](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/unavailable-capabilities.md) 和所用的 [平台 JS API](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-list.md)。内测能力先确认可用范围。
4. 按已发布契约核对实际用到的字段、版本、配额、权限和状态。若本地参考与当前契约对相关能力有出入，向开发者说明会影响实现的变化及采用的降级方案。

## 改写与出码

- 把外部 API、CDN、跳转或嵌入页面逐项列出来。优先用容器声明的能力替换；无法保留的流程应有降级方案。运行时资源放入 ZIP，使用包内相对路径。大型素材可在构建期从授权 OSS 获取，再按白名单装包。
- 把多页面导航调整成单入口内的视图切换。最终页面只引用经典脚本，事件用 `addEventListener`，依赖和分片也要满足 Chrome 61 基线。
- 相机和录音由点击等用户手势发起，处理系统授权和取消；选图、选视频可用 `<input type="file">`。复制场景保留可选中文本，输入弹窗用页内 Modal。需要 Worker 时单独核对 [经典 Worker](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-worker.md) 的运行条件。
- 在 `index.html` 保留用途、稳定布局或加载提示，将主要操作所需数据和逻辑优先准备。复杂业务和游戏拆成首屏、核心可操作、非关键资源就绪三个阶段，提供失败提示和重试。
- 持久化、文件下载、分享、窗口与安全区等优先查平台 API 的字段、最低客户端和失败码；低版本降级后核心流程仍能执行。

## 交付与验证

按 [ZIP 打包与验收](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-zip.md) 检查最终产物，再用同一 ZIP 在创服模拟器、Android 与 iOS 真机验证。记录原有流程是否保留、降级是否可用、产物路径及体积和待验证项。预览、上传和提审在用户授权后执行。

按需加读 [首屏](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-startup.md)、[工程构建](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-build.md)、[性能预算](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-budget.md) 或 [全屏笔记](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/fullscreen-experience.md)。
