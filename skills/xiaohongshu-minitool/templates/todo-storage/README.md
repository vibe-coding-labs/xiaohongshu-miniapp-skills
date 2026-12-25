# todo-storage — 容器 Storage 持久化列表

零依赖、零构建，根目录只有 `index.html`，可直接打包上传。

## 适用场景

- 待办 / 打卡 / 收藏 / 记账等「少量结构化数据 + 持久化」的小工具
- 想学会「怎么正确用平台 Storage」的起点

## 能跑通什么

| 能力 | 最低客户端 | 文件里的位置 |
| --- | --- | --- |
| `setStorage` / `getStorage` / `getStorageInfo` / `removeStorage` | 9.46（`9460`） | `todo.js` → `saveTodos()` / `loadTodos()` / `refreshStorageInfo()` |
| 窗口信息 / 安全区 | 9.49（`9490`） | `platform.js` → `applySafeArea()` |

模板演示了官方 Storage 规范里最容易踩的几条：

- `data` 必须是 **JSON 字符串**，对象要自己 `JSON.stringify`；
- 读不到 key 时 `data` 是 **空串**（iOS 也返回成功），不能直接 `JSON.parse("")`；
- 读取失败 ≠ 没有数据：保留当前状态、提示读取失败，不用默认值覆盖；
- 写入失败要保留输入并明确提示「未保存」，不能假装成功；
- **版本未知 / SDK 缺失 / 调用失败都不回退 localStorage / IndexedDB / Cookie**。

## 本地预览（带 Mock）

```sh
node scripts/dev-server.mjs --dir templates/todo-storage
# 打开 http://127.0.0.1:8787/ 新增、勾选、删除，刷新后数据仍在（Mock 存在内存里）
# 低版本：--client-version 9.42.0    应提示「当前版本不支持本地保存」
# 失败注入：--fail setStorage --fail-code setStorage=10005
```

注意：Mock 的 Storage 存在预览服务进程内存里，**刷新页面仍在、重启服务就清空**；它不是真机持久化。

## 改配置

| 想改什么 | 动哪里 |
| --- | --- |
| 存储 key | `todo.js` 的 `STORAGE_KEY`（换版本号如 `todos.v2` 可做数据迁移） |
| 数据结构 | `normalizeTodo()` + `render()` + 各动作函数 |
| 版本门槛 | `MIN_STORAGE_CLIENT`（Storage 是 9460，不要写错成 9420） |
| 清空策略 | `clearAll()` 用 `removeStorage` 只删本工具 key；不要 `clearStorage` 一把清 |

## 容量与迁移

- 单个 key 最大 1 MB、全部缓存最大 10 MB（官方 §3.7）。列表类数据要做上限，例如「最多保留 200 条」。
- 已有 H5 版本留下过 localStorage 数据的：按官方「数据衔接」流程**只读旧数据、单次迁移**，迁移确认后不再读写旧存储，不删除唯一副本。

## 打包

```sh
node scripts/lint-h5.mjs --dir templates/todo-storage
node scripts/pack.mjs --dir templates/todo-storage --out ./todo.zip
```
