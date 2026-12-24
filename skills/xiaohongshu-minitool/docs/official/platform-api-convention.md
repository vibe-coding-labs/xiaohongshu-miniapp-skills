# miniTool 调用约定

了解 window.xhs.miniTool 的调用方式、返回结构与通用约定。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention)

## 3.1 miniTool 调用约定

调用前须按 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md) 核对已注明的最低客户端版本，逐级检查命名空间与目标方法，
再满足该 API 已注明的容器、登录和授权条件。版本达标或方法存在都不保证调用成功；
未注明最低版本的 API 不得自行推定“所有版本支持”。存储失败不得触发浏览器存储回退，具体规则见
[§3.7](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage.md)。

### 调用方式与返回结构

| 项 | 规则 |
| --- | --- |
| 唯一入口 | 端能力只能通过本文公开的 `window.xhs.miniTool` 方法调用，参数形式见各节；未列出的能力不受支持 |
| 一次性异步调用 | 通过 `<apiName>(options)` 调用。传入 `success` / `fail` / `complete` 任一回调时返回 `undefined`；都不传则返回 `Promise` |
| 异步调用成功 | resolve / `success` 收到结果对象，含 `errMsg: "<api>:ok"` 及该 API 的业务字段 |
| 异步调用失败 | reject / `fail` 收到 `{ errMsg: "<api>:fail ...", errCode? }`；参数不合法时会在本地直接失败，不上行 |
| 事件监听 | `onGyroscopeChange(callback)` / `offGyroscopeChange(callback?)` 直接接收监听函数，同步返回 `undefined`，不接受 `success` / `fail` / `complete`。数据回调收到 `{ x, y, z }`，不带 `errMsg`；生命周期见 [§3.14](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-gyroscope.md) |
| 参数校验 | 按各接口声明传入字段、类型和枚举值，**表中未声明的字段不要传**。事件监听方法传入非法回调参数时会同步抛出 `TypeError` |
| 可用性判断 | 调用前用 `window.xhs && window.xhs.miniTool` 判空，核对已注明的最低客户端版本，再检查具体方法是否为函数；方法存在时仍需处理调用失败。存储能力不可用时按 [§3.7](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage.md) 处理，不因版本未知或 SDK / 方法缺失而切换浏览器存储 |

### Promise 与回调示例

```js
// Promise 形态
async function saveImage(filePath) {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.saveImageToPhotosAlbum !== "function") return;

  try {
    await miniTool.saveImageToPhotosAlbum({ filePath });
  } catch (err) {
    console.log(err.errMsg); // "saveImageToPhotosAlbum:fail ..."
  }
}

// 回调形态（返回 undefined）
function saveImageWithCallbacks(filePath) {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.saveImageToPhotosAlbum !== "function") return;

  miniTool.saveImageToPhotosAlbum({
    filePath,
    success: (res) => console.log(res.errMsg),
    fail: (err) => console.log(err.errMsg),
    complete: () => {},
  });
}
```
