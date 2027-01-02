# Storage 小工具本地缓存

使用平台 Storage 保存小工具自己的轻量数据。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage)

## 3.7 Storage — 小工具本地缓存

> [!NOTE]
> 💡 **最低客户端 9.46.0；正常业务统一使用容器 Storage。**
> 明确低于该版本时可提示升级；确需兼容时须单独实现必要兼容路径，并处理浏览器存储不可用或被清理。
> 版本未知、SDK / 方法缺失、权限拒绝、超额和调用失败均不得回退到
> `localStorage`、`sessionStorage`、`IndexedDB`、Cookie 或 Cache API。
> 历史数据迁移只读取旧数据，不继续向旧存储双写；完成迁移后业务只读写容器存储。

```js
const STORAGE_MIN_CLIENT_VERSION = 9460; // 客户端 9.46.0

async function setLocalData(key, data) {
  let serializedData;
  try {
    serializedData = JSON.stringify(data);
  } catch (error) {
    console.warn("Storage data serialization failed");
    return false;
  }
  if (typeof serializedData !== "string") return false;

  const buildVersion = await getBuildVersion();
  const miniTool = window.xhs && window.xhs.miniTool;

  if (buildVersion === null) {
    console.warn("Storage unavailable: client version unknown");
    return false;
  }
  if (!isClientVersionAtLeast(buildVersion, STORAGE_MIN_CLIENT_VERSION)) {
    console.warn("Storage requires client 9.46.0 or later");
    return false;
  }
  if (!miniTool || typeof miniTool.setStorage !== "function") {
    console.warn("Storage unavailable: SDK or method missing");
    return false;
  }

  try {
    const result = await miniTool.setStorage({ key, data: serializedData });
    const saved = !!result && result.errMsg === "setStorage:ok";
    if (!saved) console.warn("Storage did not confirm a successful write");
    return saved;
  } catch (error) {
    console.warn("Storage write failed; save was not confirmed");
    return false;
  }
}
```

调用方必须处理 `setLocalData` 返回 `false` 的情况，
保留当前输入并提示未保存；不能假设数据已成功持久化。该示例只包含正常写入路径；
必要兼容路径必须先取得有效版本并确认 `clientVersion !== null && clientVersion < 9460`
（`clientVersion = getClientVersion(buildVersion)`），
不得从通用 `catch`、版本未知或方法缺失分支进入。

### 已有工具的数据衔接

1. 先调查历史版本的存储位置、key、数据结构、账号归属和有效期；未读到数据不能直接认定用户从未保存。
2. 在支持容器 Storage 的客户端中，以容器数据为准；仅对尚未迁移的历史记录读取旧存储。两处都有数据时须先确定冲突规则，不能用旧值覆盖用户的新修改。
3. 按业务数据版本转换并校验旧数据，逐项写入容器 Storage，再读回核对；全部待迁移记录确认成功后才能记录迁移完成。
4. 迁移须可重试且重复执行不覆盖新数据。读取、解析、写入或校验失败时保留旧数据，不标记完成，也不删除唯一副本。
5. 迁移完成后停止业务对旧存储的读写；只按已确认的迁移范围清理本工具旧 key，不调用全量清理破坏无关数据。历史数据已被清理时应如实提示，不能承诺可恢复。

### 缓存接口一览

| API | 参数 | 结果 / 说明 |
| --- | --- | --- |
| `setStorage` | `key: string`、`data: string`、`encrypt?: boolean` | 写入或覆盖缓存；`data` 必须是 JSON 字符串 |
| `getStorage` | `key: string`、`encrypt?: boolean` | 返回 `{ data }`；有缓存时 `data` 为 JSON 字符串；key 不存在时，Android 的 `data` 为 `null`，iOS 为 `""`。`encrypt` 须与写入时一致 |
| `getStorageInfo` | 无 | 返回 `{ keys, usedBytes, limitBytes }`；`usedBytes` 为已用容量，`limitBytes` 为容量上限，单位均为字节，不能查询键名和单条值上限 |
| `removeStorage` | `key: string` | 删除指定缓存 |
| `clearStorage` | 无 | 清空当前小工具的全部缓存 |

### 配额与数据格式

- 当前 iOS / Android 默认额度：键名 512 B、单条值 3 MiB、当前小工具总量 10 MiB，均按 UTF-8 字节计算。实际总额度以 `getStorageInfo()` 返回的 `limitBytes` 为准，不用该接口推算键名和单条值上限。
- `data` 只支持 JSON 字符串。对象、数组等数据必须先用 `JSON.stringify` 序列化；读取后先判断是否无数据，再用 `JSON.parse` 解析。
- 读取结果中的 `data` 为 `null` 或空字符串 `""` 时，按无缓存处理；iOS 在 key 不存在时仍走成功回调或 Promise resolve，返回的 `data` 为 `""`，不能直接执行 `JSON.parse("")`。
- 读取失败或 JSON 解析失败不代表没有历史数据；保留现有状态并提示读取失败，不得直接用默认值覆盖或改读浏览器存储。存储接口调用失败也不等于写入一定未发生。
- `encrypt` 默认为 `false`；读取时必须与写入时保持一致。
- 这些 API 同时支持 Promise 与 `success` / `fail` / `complete` 回调。

```js
const miniTool = await getMiniToolForClient(9460, [
  "setStorage", "getStorage", "getStorageInfo", "removeStorage", "clearStorage",
]);
if (!miniTool) return; // 提示存储不可用；不能进入浏览器存储回退。

await miniTool.setStorage({
  key: "profile",
  data: JSON.stringify({ nickname: "小红薯" }),
});

const { data } = await miniTool.getStorage({ key: "profile" });
const profile = data === null || data === "" ? null : JSON.parse(data);
const { keys, usedBytes, limitBytes } = await miniTool.getStorageInfo();

await miniTool.removeStorage({ key: "profile" });
await miniTool.clearStorage();
```
