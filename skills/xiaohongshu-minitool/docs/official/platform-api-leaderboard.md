# 排行榜

读取和维护小工具的排行榜数据。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-leaderboard)

## 3.16 排行榜

> 排行榜 API 需要客户端 **9.51+**，
> 以 `9510` 作为最低客户端版本判断值，判断方式见 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)；
> 未授权（errCode 1005）时隐藏排行榜入口并降级。

排行榜提供公开成绩榜单与本人排名。`board` 为榜位整数 1–5（默认 1）；
`period` 为周期枚举 `"all" | "month" | "week" | "day"`（默认
`"all"`），非法值会在本地直接报错（errCode 10001，请求未发出）。
昵称由平台填充并仅在返回值中出现，不得自行采集或存储用户小红书资料。

### 排行榜接口一览

| API | 参数 | 结果 / 说明 |
| --- | --- | --- |
| `submitScore` | `board?`、`score: number` | 提交成绩（绝对分数，原值不缩放、不取整，须在 -1,000,000 ~ 1,000,000 区间内，超出返回 1004）。返回 `{ score }`：总榜历史最高分（已合并本次提交） |
| `getRankList` | `board?`、`period?` | 返回 `{ data: [{ rank, score, nickname }] }`：前 100 名，按分数降序；不传 `limit`、不分页，最多返回 100 条；按 `data` 实际长度渲染 |
| `getMyRank` | `board?`、`period?` | 返回 `{ status, rank, score }`；先判 `status` 再消费 `rank` / `score` |

### 提交与查询示例

```js
const miniTool = window.xhs && window.xhs.miniTool;

const mine = await miniTool.submitScore({ board: 1, score: 96.8 });
// mine: { score } —— 总榜历史最高分

const list = await miniTool.getRankList({ board: 1, period: "day" });
// list.data: [{ rank, score, nickname }]

const my = await miniTool.getMyRank({ board: 1, period: "day" });
// my: { status, rank, score }
```

> **上传授权**：使用 `submitScore` 的小工具，上传至创服平台时必须勾选「用户头像昵称授权」，
> 榜单展示的用户昵称依赖该授权；未勾选时排行榜调用会按未授权失败处理（errCode 1005，见下方错误码表），
> 应隐藏排行榜入口并降级。

### 排名状态与周期规则

`getMyRank` 的 `status` 取值（SDK 原样透传后端状态值，
均为查询成功的业务状态，不是错误）：

| status | 含义 | rank / score |
| --- | --- | --- |
| `EXACT` | 前 500 名内，精确名次 | `rank` 为 1–500；`score` 为本人最好成绩 |
| `OVER_LIMIT` | 有成绩但在 500 名外 | `rank` 与 `score` 均为 null，建议展示「500+」 |
| `NO_SCORE` | 已参与但本期无成绩 | 均为 null |
| `NOT_PARTICIPATING` | 未参与 | 均为 null |

- 各周期只保留最好成绩，更低分提交也算成功（返回历史最高分）；同分先写入者靠前，名次唯一不并列。
- `score` 须为有限数值且在 -1,000,000 ~ 1,000,000 区间内，超出返回 1004。数值量级大的游戏（挂机 / 养成 / 经营类）先换算单位（如以「万」计）再提交，同一榜单内保持单位一致即可比较。
- 接口限频同云存储：默认每个小工具每个接口 150 QPS，超限返回 2009；勿在游戏循环 / 高频定时器里密集调用，榜单结果做本地缓存（30s ~ 60s）后再展示。
- 一次提交在服务端事务内拆总 / 月 / 周 / 日四榜；周期按北京时间 0 点重置（每周一、每月 1 日），新一期不沿用上期成绩，不提供历史榜单查询。
- 榜单缓存未就绪返回 2002，不能当空榜或榜外渲染，应显示加载态并做有限次退避（如 500ms / 1s / 2s / 4s）；`data: []` 才是真实空榜（确实没人上榜）。
- `nickname` 用户资料暂缺时为 null，渲染自行兜底。

### 云存储与排行榜错误码

失败对象为 `{ errMsg, errCode? }`，**判码用 `errCode` 整数**：
后端业务失败为后端整数码原值透传；10001 为本地参数错；10003 为容器白名单拒绝；
网关层失败不带 `errCode`。

| errCode | 含义 | 处理 |
| --- | --- | --- |
| `1001 / 10001` | 参数不合法（后端 / 本地） | 修正参数，重试无意义 |
| `1002` | 批量条数超限 | 拆批后重试 |
| `1003` | 单条内容过大（content 超过 64KB） | 精简 content |
| `1004` | 分数超出 ±1,000,000 / 非有限值 | 修计分逻辑 / 换算单位 |
| `1005 / 1006` | 排行榜 / 云存储未授权 | 隐藏入口，降级 |
| `2001` | 存储读写失败 | 常规错误处理，勿伪装成「无数据」 |
| `2002` | 榜单未就绪 | 有限次退避，勿当空榜 |
| `2003` | 批量部分成功 | 走成功路径，逐项判 status |
| `2004` | 写入结果未知 | 标记待确认，query 对账，**禁止重发** |
| `2005` | 存储记录唯一键冲突 | 核对冲突来源后再决定重试策略 |
| `2008` | 授权服务不可用 | 稍后重试一次，仍失败则降级 |
| `2009` | 该应用调用此接口过于频繁（按「小工具 × 接口」限频，默认每个小工具每个接口 150 QPS） | 降低调用频率，勿密集轮询 |
| `2999` | 内部错误 | 可重试一次并控制频率 |
| `10003` | 容器白名单拒绝 | 反馈平台开通 |

> 如需展示当前互关好友的成绩，请使用平台标准 [好友榜（内测）](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-friend-rank.md)，与普通排行榜独立。普通榜的 100 条上限不适用于本人排名或好友榜。
