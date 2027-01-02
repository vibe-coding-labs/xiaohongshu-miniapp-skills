# 小工具 AI 文本生成模型下线通知

旧版模型 deepseek-v4-flash 已于北京时间 2026 年 12 月 7 日 00:00 下线。请改用 DeepSeek-V4.1-Flash-1017。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/notice-ai-text-model-retirement)

涉及能力 · [AI 文本生成](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-ai.md)

> [!IMPORTANT]
> **下线时间（北京时间）**
>
> 2026 年 12 月 7 日 00:00

## 变更内容和影响

旧版模型 `deepseek-v4-flash` 已下线。如果你的小工具仍在使用该模型，请尽快更换模型并发布新版本。

| 下线模型 | 替代模型 |
| --- | --- |
| `deepseek-v4-flash` | `DeepSeek-V4.1-Flash-1017` |

## 如何更换模型

请检查小工具代码中的 `window.xhs.AI.createModel()` 调用或模型配置。若仍使用旧模型，请按以下步骤更新。

1. 将代码或配置中的模型 ID 更新为 `DeepSeek-V4.1-Flash-1017`。
2. 在小红书 App 内打开小工具，用典型场景测试文本生成，确认结果能正常返回和展示。
3. 在创作服务平台提交更新，并确认小工具新版本已发布。

## 未及时更换会怎样

如果已发布的小工具仍在调用旧模型，平台会尝试将请求转发至新模型，但无法保证小工具正常使用。
