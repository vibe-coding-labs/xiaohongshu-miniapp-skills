# 游戏与 WebGL

优化 CPU 提交、GPU 绘制、Shader、材质和资源回收。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-games)

## 7.6 游戏与 WebGL 优化

### 图形性能排查顺序

按「场景准备 → CPU 提交 → GPU 绘制 → 资源回收」找瓶颈。首关只准备必要模型、纹理、Shader 和输入，
后续关卡及高画质资源按需加载。普通静态场景按需绘制，连续动画在页面隐藏时暂停。

### 案例一：CPU 提交跟不上大量重复物体

固定关卡与可见物体数量，比较逐对象提交和按材质分组后的批处理。WebGL 2 可用实例化，
WebGL 1 先检测 `ANGLE_instanced_arrays`，缺失时保留普通绘制或静态合并。
按空间区块拆批以维持裁剪效果，透明物体保留需要的排序。记录 draw call、三角形数及 CPU 提交耗时。
[MDN · 批处理绘制](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices#batch_draw_calls) ·
[Khronos · WebGL 1 实例化](https://registry.khronos.org/webgl/extensions/ANGLE_instanced_arrays/)

### 案例二：高 DPR 和后处理导致 GPU 绘制超预算

保持 CSS 画布尺寸不变。400 × 800 CSS 像素的场景从 DPR 3 调到 1.5，绘制缓冲区从 288 万降到 72 万像素。
用同一镜头比较帧间隔与清晰度，确认点击坐标仍正确。再逐项关闭全屏滤镜、实时阴影和透明层，
区分像素填充、额外渲染通道及画质影响。

```js
// 示例按绘制缓冲区像素预算估算比例。CSS 尺寸须大于 0。
const pixelRatio = Math.min(
  window.devicePixelRatio || 1,
  1.5,
  Math.sqrt(2000000 / (cssWidth * cssHeight))
);
```

以上为起点值，按真机和设备能力调整。调整画布后同步更新 viewport、相机和关联渲染目标。
[MDN · 绘制缓冲区](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices#consider_rendering_to_a_smaller_back_buffer)

### 案例三：首次切换材质卡顿

先准备首关必要材质，把高画质和后续关卡变体移出关键路径。
支持 `KHR_parallel_shader_compile` 时跨帧查询完成状态，再检查链接结果并实际绘制。
扩展缺失时减少变体并分批准备。记录首次材质切换长帧、首关可玩时间和失败日志。
[Khronos · Shader 编译扩展](https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile/)

### 质量档与降级策略

从经过验证的低档或中档起步，控制画布像素、纹理、粒子与后处理。连续渲染时用前台稳定窗口观察帧间隔，
排除启动编译、页面隐藏和按需绘制空闲期。以 30 FPS 为目标时一帧约 33.3 ms，仍需为输入、业务逻辑和渲染共同留出预算。
多个窗口持续超预算时逐档降低画质，避免按单帧抖动频繁切换。能力检测失败或 Shader 无法绘制时，直接尝试兼容实现。

### 纹理、内存和前后台切换

- 按显示尺寸导出纹理，计算解码、GPU 副本、mipmap 和渲染目标。压缩文件字节数与运行时显存分开记录。
- 按资源所有权释放纹理、几何和渲染目标。反复切场景，记录资源数量变化并确认仍在使用的共享素材可用。
- 前台恢复时重置帧间隔，只恢复一条渲染循环。上下文丢失时保留游戏状态并有限恢复，失败后走可操作的降级路径。
- 生产帧循环避免同步回读和频繁 GPU 状态查询。诊断时可在支持的端少量采样 GPU timer query，跨帧读取并丢弃 disjoint 样本。 [Khronos · GPU 计时](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/)

完整的设备能力判断、故障恢复和降级要求见 [§5 WebGL / 图形计算边界](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/webgl-boundaries.md)。
