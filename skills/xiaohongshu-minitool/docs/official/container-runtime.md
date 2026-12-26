# 运行环境

了解小工具容器的运行方式、兼容基线与开发入口。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/container-runtime)

小工具是运行在**受限沙箱环境**里的**纯 Web 应用（HTML / CSS / JS）**，请把它当作一个“能力受限的浏览器页面”来开发。

> [!NOTE]
> **📋 创作入口：使用小工具上传页的改写口令。**
> 
> 通过上传页手动上传时，无论从零创作还是改写现有 H5，都应在“第一步：调整为符合小红书规范的代码格式”中
> **完整复制当前口令**并发送给工作区内的 AI 助手。AI 助手须按口令下载对应版本 Skill、
> 解压到指定目录、读取 `SKILL.md`，再对当前产物进行校验、修复和打包；完成后将生成的 zip
> 用于上传页第二步。本能力清单用于解释容器边界，**不能代替上传页口令**，也不要沿用手工保存的旧口令。
> 如需由第三方 Agent 管理小工具，请参照下方[第三方 AI 工具开发指南](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/container-runtime.md#section-1-1-第三方-ai-工具开发指南)。

## 兼容基线与容器边界

- **技术栈 · 标准 Web 技术栈**：使用容器允许的 HTML / CSS / JS 与 Web API 开发；Android 最终产物须同时满足 ES2017 与 Chrome / WebView 61 兼容要求。
- **兼容性 · Android 10+ / iOS 18.4+**：Android 产物仍须兼容 Chrome / WebView 61；系统门槛、内核门槛与客户端接口版本分别判断。
- **平台能力 · JS API（window.xhs）**：容器自动注入 JS API SDK，可调用 AI 文本生成、发布笔记、关注作者、保存相册、屏幕常亮、云存储、排行榜、窗口信息、定位、振动和陀螺仪等能力；各能力须满足对应客户端版本、开放范围与授权条件，详见 [API 一览](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-list.md)。无需自行引入脚本。
- **沙箱 · 安全沙箱**：容器对部分敏感 Web 能力做了限制（详见下文），并对文件选择、页面跳转等做了统一管控。
- **隔离 · 独立隔离**：每个小工具拥有独立的存储与运行环境，小工具之间互相隔离、无法访问彼此数据，也无法互相通信。
- **网络边界 · 页面不能主动联网**：页面、脚本、图片、字体等资源必须完整放入上传包，网页不能直接请求外部服务。平台管理的静态资源分发见 [静态资源优化](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-asset-optimization.md)，可用平台能力见 [API 一览](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-list.md)。

## 1.1 第三方 AI 工具开发指南

你可以将自己小红书账号的小工具管理权限开放给第三方 Agent，
在自己的 Agent 中完成**开发、测试、真机预览、上传和查询审核状态**的全流程。

1. 进入[小红书创作服务平台](https://creator.xiaohongshu.com/new/red-app)， 登录自己的小红书账号，找到 **Builder Hub → 小工具**页面。
2. 点击页面上的“**用agent创作**”。
3. 勾选弹窗中的“**让agent帮我管理小工具**”，复制开发口令并发送给自己的 Agent， 按照 Agent 的提示完成后续操作即可。

> [!WARNING]
> 使用 [AI 文本生成](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-ai.md) 无需申请。通过第三方 Agent 发布时，请确认发布配置中已选中「AI 对话」。如果 Agent 不支持设置该能力，请在小红书创作服务平台上传并勾选「AI 对话」。
