# 陀螺仪

监听设备角速度并处理采样、停止与异常。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-gyroscope)

## 3.14 陀螺仪

> 陀螺仪采集与监听接口均需要客户端 **9.50+**，以 `9500`
> 作为最低客户端版本判断，方法见 [§3.6](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)。

获取设备绕各轴旋转的角速度。采集启停与数据监听各自独立：先注册监听，再开始采集；
业务结束时停止采集并解除监听。

### 采集与监听接口

| API | 参数 | 返回与职责 |
| --- | --- | --- |
| `startGyroscope(options?)` | `interval` 可选，见下表 | 异步开始采集，遵循 [§3.1](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md) |
| `stopGyroscope(options?)` | 无 | 异步停止采集，遵循 [§3.1](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md)，保留监听 |
| `onGyroscopeChange(callback)` | 必填函数 | 同步注册监听，返回 `undefined`；不启动采集 |
| `offGyroscopeChange(callback?)` | 可选函数 | 同步解除监听，返回 `undefined`；不停止采集 |

### 采样参数

`startGyroscope` 的 `interval` 为可选 string，
默认 `normal`。以下为采样档位，实际事件到达间隔受设备和运行状态影响。

| interval | 采样间隔 | 默认 |
| --- | --- | --- |
| `ui` | 60 ms | 否 |
| `normal` | 200 ms | 是 |

### 监听数据

`callback(frame)` 每次收到一帧 `{ x, y, z }`，
不带 `errMsg`；各字段表示**角速度**，不是姿态角。
`startGyroscope` / `stopGyroscope` 的成功结果无额外业务字段。

| 字段 | 类型 | 单位 | 说明 |
| --- | --- | --- | --- |
| `x` | number | rad/s | 绕 X 轴的角速度 |
| `y` | number | rad/s | 绕 Y 轴的角速度 |
| `z` | number | rad/s | 绕 Z 轴的角速度 |

### 启停采集示例

```js
function handleGyroscopeChange(frame) {
  // frame.x / frame.y / frame.z：角速度，单位 rad/s。
  // 在此更新业务状态，避免逐帧执行重任务。
}

function hasGyroscopeApi() {
  const miniTool = window.xhs && window.xhs.miniTool;
  return !!miniTool &&
    ["startGyroscope", "stopGyroscope",
     "onGyroscopeChange", "offGyroscopeChange"].every(function (name) {
      return typeof miniTool[name] === "function";
    });
}

async function startMotion() {
  if (!hasGyroscopeApi()) return;
  try {
    miniTool.onGyroscopeChange(handleGyroscopeChange);
    await miniTool.startGyroscope({ interval: "ui" });
  } catch (err) {
    miniTool.offGyroscopeChange(handleGyroscopeChange);
    console.log(err.errMsg || err.message);
  }
}

async function stopMotion() {
  if (!hasGyroscopeApi()) return;
  try {
    await miniTool.stopGyroscope();
  } catch (err) {
    console.log(err.errMsg || err.message);
  } finally {
    miniTool.offGyroscopeChange(handleGyroscopeChange);
  }
}
```

由单一业务管理上述示例的启停，按交互串行调用 `startMotion()` /
`stopMotion()`，前一次操作结束后再执行下一次。业务结束时主动清理，
不依赖页面卸载阶段的异步调用完成。

### 后台切换与生命周期

- `stopGyroscope()` 只停止采集，保留已注册的监听，再次开始后原监听继续收帧；未开始时调用停止可正常成功。
- 同一函数引用重复注册会去重；`offGyroscopeChange(callback)` 移除对应监听，`offGyroscopeChange()` 清空全部监听。
- `on/off` 不接受 `success` / `fail` / `complete`，不返回 Promise；非法回调参数会同步抛出 `TypeError`。
- 设备无陀螺仪等不支持情况通过开始采集失败暴露，`errCode` 为 `10002`。
- 已启动的采集在后台或页面隐藏时暂停，回前台自动续采。
- 多个组件共享陀螺仪时，统一协调采集启停，各组件只移除自己的监听。
