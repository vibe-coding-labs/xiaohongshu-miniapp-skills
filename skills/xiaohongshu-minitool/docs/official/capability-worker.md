# Worker

了解 Dedicated Worker 的入口、配额、CSP 和后台回收规则。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-worker)

## 2.8 Worker

**最低支持客户端 9.53**。仅支持 Dedicated Worker（`new Worker()`），
不支持 SharedWorker 和 Service Worker。与标准 Web Worker 的差异如下。

### 入口、配额与生命周期

| 项目 | 小工具容器约束 |
| --- | --- |
| 脚本入口 | 仅支持上传包内的 classic `.js` 脚本。module Worker、外部 URL、`blob:` / `data:` 和运行时生成的临时脚本不可用。 |
| 实例配额 | 每个页面同时最多一个 Worker，超出时抛出 `QuotaExceededError`。调用 `terminate()` 或平台回收后释放名额。`error` 和 `self.close()` 后仍需由页面调用 `terminate()` 释放。 |
| CSP 策略 | Worker 的 CSP 策略与容器一致，网络请求、脚本加载及动态代码执行受容器限制，见本文“资源加载规则”和“禁用行为”。依赖需预先打包进入口脚本，禁止追加脚本或创建子 Worker。 |
| 后台回收 | 页面连续隐藏 30 秒后回收 Worker，提前返回会取消计时，期间新建实例沿用本轮期限。到期仍隐藏时创建会抛出 `SecurityError`。返回页面后需重新创建实例、恢复任务数据。 |
| `worker.onTerminate(callback)` | 新增终止通知，名额释放后异步回调。参数 `"主动"` 表示页面调用了 `terminate()`，`"system"` 表示平台回收。同一回调对同一实例只通知一次。 |
| `worker.offTerminate(callback)` | 注销指定终止回调，省略参数时清理本实例全部终止监听。 |

回收通知可能延后执行，页面或进程销毁时不保证收到通知。
