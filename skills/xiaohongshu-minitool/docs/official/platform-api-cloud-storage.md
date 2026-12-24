# 云存储

在同账号、跨设备场景中恢复用户数据。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-cloud-storage)

## 3.16 云存储

> 云存储 API 需要客户端 **9.51+**，
> 可复用 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md) 的版本判断方式，以 `9510`
> 作为最低客户端版本判断值；调用前先做方法存在性探测，未授权（errCode 1006）时隐藏入口并降级。

云存储提供「用户 × 小工具」隔离的个人数据：同账号换设备后数据可恢复，
创作者不可见用户存储内容。`collection` 为业务分类（相当于数据表名，如
`todos`）；`content` 为完整业务 JSON 对象，不是字符串。
逐项写入结果的 `status` 为三态：`SUCCESS` 已完成 /
`FAILED` 确认失败 / `UNKNOWN` 结果不确定。

### 云存储接口一览

| API | 参数 | 结果 / 说明 |
| --- | --- | --- |
| `addCloudStorage` | `collection: string`、`items: { content }[]`（非空数组；每项 `content` 必须为对象，传字符串会在本地报错） | 批量新增，返回 `{ data: [{ id, status }] }`；`id` 为服务端生成的 24 位十六进制。**逐项结果按位置与输入一一对应**，不要用返回 id 做对应；UNKNOWN 且后端未返回 id 时该项 `id` 为空串 |
| `updateCloudStorage` | `collection: string`、`items: { id, content }[]`（非空数组，同批不允许重复 id） | 批量**整行覆盖**（非字段合并）：未提交字段不保留，要保留的字段必须一起提交。返回逐项 `{ id, status }`（后端未返回 id 时回退输入 id） |
| `queryCloudStorage` | `collection?`、`ids?`、`limit?`、`cursor?` | 统一查询，返回 `{ items: [{ id, collection, content }], nextCursor?, hasMore? }`。传 `ids`（非空、不重复）为点查，此时 `collection` 必填，只返回命中记录、不返回分页字段；只传 `collection` 为分类分页；都不传为跨全部分类分页 |
| `removeCloudStorage` | `collection: string`、`ids: string[]`（非空、不重复） | 按 id 批量硬删；**重复 id 在 SDK 本地直接拒绝（errCode 10001，请求未发出）**；幂等（目标不存在也成功）。返回逐项 `{ id, status }` |

### 写入与查询示例

```js
const miniTool = window.xhs && window.xhs.miniTool;

const res = await miniTool.addCloudStorage({
  collection: "todos",
  items: [{ content: { text: "买菜", done: false } }],
});
// res.data[0]: { id, status }

const page = await miniTool.queryCloudStorage({ collection: "todos" });
// page: { items: [{ id, collection, content }], nextCursor?, hasMore? }，limit 默认 20

await miniTool.updateCloudStorage({
  collection: "todos",
  items: [{ id, content: { ...old.content, done: true } }], // 整行覆盖，要保留的字段必须一起提交
});

await miniTool.removeCloudStorage({ collection: "todos", ids: [id] });
```

### 重试、分页与配额

- 批量写非事务：顶层成功（含部分成功）不等于每条成功，必须逐项判 `status`；`FAILED` 可重放，`UNKNOWN` 走 `queryCloudStorage` 对账。
- `updateCloudStorage` 无版本校验：多端并发编辑同一记录时，以后生效的写入为准。
- 分页以 `nextCursor` 逐页翻取，**末页不返回该字段**；`limit` 须为正整数（默认 20），翻页时查询参数保持一致。翻页不保证跨页快照一致，期间的新增和删除可能影响后续页；游标版本变更后旧游标失效，需从首页重查。
- 读取失败整次 reject，`items: []` 才代表「确实没有」；不得把读失败当无数据渲染。
- 删除不可恢复；删除后如有在途延迟写请求，可能重建同 id 记录。
- 配额上限：单批最多 100 条（`items` / `ids`，超限返回 1002）；单条 `content` 经 JSON 序列化（UTF-8）后不超过 **64KB（65536 字节）**，超限返回 1003。存档类数据只存必要字段、剔除静态配置；超大存档自行分条拆分（主记录 + 分段记录）。
- 接口限频：云存储 / 排行榜全部接口按「小工具 × 接口」维度限频，默认每个小工具每个接口 **150 QPS**（一次调用消耗一次额度，批量条数不额外拆分），超限返回 2009 且发生在鉴权之前。请勿在游戏循环 / 高频定时器里直接调用：写入先在本地节流合并（如分钟级落一次云），榜单结果做本地缓存（30s ~ 60s）后再展示。
