# 数据存储

选择适合小工具的本地缓存、文件系统和云存储方案。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-storage)

## 2.4 数据存储

| 能力 | 说明 |
| --- | --- |
| Storage JS API | 正常业务的本地键值数据统一使用容器 Storage；最低客户端 9.46.0，版本判断见 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)，API 见 [§3.7](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage.md) |
| 文件系统 JS API | 用于持久文件和二进制数据；客户端 9.49+ 可用，API 见 [§3.8](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-file-system.md) |
| 云存储 JS API | 同账号跨设备恢复的个人数据（存档、草稿等）；客户端 9.51+ 可用，API 见 [§3.15](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-cloud-storage.md) |
| localStorage / sessionStorage / IndexedDB / Cookie / Cache API | 仅在明确低于 Storage 最低客户端版本且确需兼容时使用；历史数据迁移另见 [§3.7](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage.md)。版本未知、SDK / 方法缺失及调用失败均不能触发回退 |

> [!WARNING]
> **正常业务统一读写容器存储，兼容和迁移分开实现。**
> 只有明确低于对应版本要求的客户端才可进入必要兼容路径。版本未知、缺 SDK、
> 新客户端缺方法、权限拒绝、超额或调用失败，都不能触发浏览器存储回退。
> 浏览器存储不保证可用或长期保留，必要兼容路径须处理读写异常、数据缺失与清理。
> 更新已有工具时必须调查历史数据，并按 [§3.7](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage.md) 完成数据衔接。

- 数据仅属于当前小工具，其他小工具与外部无法访问。请勿假设数据永久持久化。
