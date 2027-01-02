# getLocation 获取单次定位

获取用户授权后的一次定位结果。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-location)

## 3.12 getLocation — 获取单次定位

> 需要客户端 **9.49+**，以 `9490` 作为最低客户端版本判断，方法见
> [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)。

通过客户端获取一次定位。调用：`getLocation(options?)`，
Promise / 回调与通用结果遵循 [§3.1](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md)。

### 请求参数

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `type` | string | 否 | `wgs84`（GPS 坐标）或 `gcj02`（地图坐标）；Android 默认 `gcj02`；iOS 国内默认 `gcj02`、境外默认 `wgs84`。地图场景显式传 `gcj02`，GPS 坐标显式传 `wgs84` |

### 成功结果

除通用 `errMsg` 外，以下业务字段均可选，使用前先检查是否返回。

| 字段 | 类型 | 必有 | 说明 |
| --- | --- | --- | --- |
| `latitude` | number | 否 | 纬度，范围 [-90, 90] |
| `longitude` | number | 否 | 经度，范围 [-180, 180] |
| `speed` | number | 否 | 速度，单位 m/s |
| `accuracy` | number | 否 | 位置精确度，单位 m |
| `altitude` | number | 否 | 高度，单位 m |
| `verticalAccuracy` | number | 否 | 垂直精度，单位 m；未返回时本次无该精度信息 |
| `horizontalAccuracy` | number | 否 | 水平精度，单位 m；未返回时本次无该精度信息 |

> 双端均需兼容字段缺失：未返回的字段读取为 `undefined`，SDK 不会补齐为
> `0`。精度字段返回 `0`，也不能据此认定定位完全精确。

### 获取定位示例

```js
async function locateOnce() {
  const miniTool = window.xhs && window.xhs.miniTool;
  if (!miniTool || typeof miniTool.getLocation !== "function") return;

  try {
    const location = await miniTool.getLocation({ type: "gcj02" });
    if (!Number.isFinite(location.latitude) ||
        !Number.isFinite(location.longitude)) {
      console.log("本次定位未返回完整经纬度");
      return;
    }

    if (!Number.isFinite(location.verticalAccuracy)) {
      console.log("本次无垂直精度信息");
    }
    if (!Number.isFinite(location.horizontalAccuracy)) {
      console.log("本次无水平精度信息");
    }

    // 精度字段不补成 0，返回 0 也不代表完全精确。
    // 在业务内存中使用原始结果，不打印精确坐标。
    return location;
  } catch (err) {
    // 权限拒绝：保留手动选择；失败或定位超时：让用户主动重试。
    console.log("本次定位未完成", err.errMsg || err.message, err.errCode);
  }
}

// 由用户发起定位的交互调用 locateOnce()，接收结果后交给业务使用。
```

### 授权与异常处理

- 授权、系统定位开关和相关失败由客户端处理，权限拒绝时保留手动选择，定位失败或超时时提供用户主动重试入口。
- 经纬度可能合法地为 `0`，用有限数检查，避免用真假值判断字段是否存在。
- 仅获取单次定位，不提供持续定位、后台定位或轨迹监听，避免轮询调用。
- 精确坐标只交给需要它的业务使用，不写入日志或埋点。
