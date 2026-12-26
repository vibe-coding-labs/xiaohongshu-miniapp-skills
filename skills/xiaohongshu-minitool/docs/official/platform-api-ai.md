# AI 文本生成

通过平台 AI 接口完成对话和文本生成。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-ai)

## 3.10 AI 文本生成

> **平台已提供对话模型。** 无需 API key、自定义模型服务地址或 token 费用。
> AI 文本生成已向所有小工具开放，无需申请。发布小工具时，请在「高级能力」中勾选「AI 对话」。
> 此能力仅在小红书 App 小工具容器中有效。若调用时返回 `AI_NOT_ALLOWED`，请检查已发布版本是否勾选了「AI 对话」。

经典脚本通过 `window.xhs.AI` 创建模型，再调用
`generateText()`。本期仅支持非流式文本生成，回复会整段一次性返回。

### 生成文本示例

```js
const ai = window.xhs && window.xhs.AI;
if (!ai) {
  // 提示用户在支持该能力的小红书 App 中打开
  return;
}

const model = ai.createModel("DeepSeek-V4.1-Flash-1017");
const result = await model.generateText({
  messages: [
    { role: "system", content: "你是一位简洁、友好的灵感助手。" },
    { role: "user", content: userInput },
  ],
});

const text = (result.choices &&
  result.choices[0] &&
  result.choices[0].message &&
  result.choices[0].message.content) || "";
```

### 模型与参数

| 项 | 说明 |
| --- | --- |
| `DeepSeek-V4.1-Flash-1017` | 推荐使用，文本生成效果优于 `deepseek-v4-flash`，可替代旧模型。 |
| `deepseek-v4-flash`（即将下线，详见[通知](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/notice-ai-text-model-retirement.md)） | 通用对话能力，遵循人设指令，表现稳定。下线时间为 2026 年 12 月 7 日 00:00（北京时间）。 |
| `dots-3-note-prev` | 小红书自研“点点”模型，自带点点人格和小红书调性 |
| `messages` | 最多 40 条、总计最多 12000 字符；`role` 使用 `system` / `user` / `assistant` |
| `max_output_tokens` | 最大 2048；超出时自动收敛 |
| `temperature` | 范围 0–1.5 |

### 有记忆的对话页

平台不会保存会话上下文。页面内用数组维护 `messages`，每次调用全量传入；
只保留 system prompt 和最近十几轮。需要下次打开继续聊时，使用 [§3.7](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage.md) 的
`setStorage` / `getStorage` 保存裁剪后的历史。

```js
const messages = [
  { role: "system", content: "你是一位小红书文案灵感助手。" },
];
const model = window.xhs.AI.createModel("DeepSeek-V4.1-Flash-1017");

async function sendMessage(content) {
  messages.push({ role: "user", content });
  sendButton.disabled = true;
  loadingBubble.hidden = false;

  try {
    const result = await model.generateText({
      messages: [messages[0]].concat(messages.slice(1).slice(-20)),
      max_output_tokens: 800,
      temperature: 0.8,
    });
    const reply = (result.choices &&
      result.choices[0] &&
      result.choices[0].message &&
      result.choices[0].message.content) || "";

    messages.push({ role: "assistant", content: reply });
    answerElement.textContent = reply; // 模型输出仅按纯文本渲染
    await window.xhs.miniTool.setStorage({
      key: "ai-chat-history",
      data: JSON.stringify([messages[0]].concat(messages.slice(1).slice(-20))),
    });
    console.log("AI request_id:", result.request_id);
  } finally {
    loadingBubble.hidden = true;
    sendButton.disabled = false;
  }
}
```

> **配额与内容安全：** 每个用户的每日调用次数有限，达到上限时返回
> `AI_QUOTA_EXCEEDED`。system prompt、用户输入和模型输出都会经过内容审核，命中时返回
> `AI_CONTENT_BLOCKED`。成功响应包含 `request_id`，排查问题时请一并提供。
> `choices` 可能为空，业务必须处理空结果。

### 已有外部模型怎么迁移

1. 移除小工具包内的 API key 和自定义模型 URL，避免密钥泄漏。
2. 保留现有 prompt、人设、交互和消息裁剪，只把模型调用替换为 `window.xhs.AI`。
3. 真机调用后检查成功响应的 `request_id`，或确认收到平台 AI 错误码，以判断链路已经接通。
