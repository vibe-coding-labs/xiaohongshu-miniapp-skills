# 框架与引擎

评估 React、Vue、组件库以及 2D / 3D 引擎成本。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-frameworks)

## 7.4 第三方框架、组件库与游戏引擎

先用最小真实场景验证所选版本和依赖组合。检查首屏成本、最终脚本格式、运行期 API、资产格式和关闭页面后的清理。
已有框架优先减少依赖和启动工作，迁移应有可测的收益。

### 框架和引擎选型

- **React。** 静态标题与说明可以放在应用挂载点外。已有构建期预渲染时，再考虑用 `hydrateRoot` 复用对应标记。 保证初次输出一致，避免挂载时清空首屏、重复渲染或丢失输入。 [React · hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot)
- **Vue。** 优先使用构建期模板编译、按需导入和稳定的 props。对大列表先分页或虚拟化。 重视视图挂载和响应式更新的实际成本，避免每次输入触发全列表计算。 [Vue · 性能指南](https://vuejs.org/guide/best-practices/performance.html)
- **组件库与工具包。** 只引入实际用到的组件、图标、语言和主题。 从产物核对按需导入是否生效，以及主题、运行时和 polyfill 是否重复。测试动态类名和按需样式是否保留。
- **PixiJS 等 2D 引擎。** 对重复精灵评估图集和批处理，控制滤镜范围、混合状态切换和动态文字更新。 锁定引擎版本并检查真实渲染后端与加载器行为。可用的引擎 API 仍受容器的请求和文件规则约束。 [PixiJS · 性能实践](https://pixijs.com/8.x/guides/concepts/performance-tips)
- **Three.js 等 3D 引擎。** 按锁定版本核对渲染器、材质、加载器及扩展。Three.js 的 `WebGLRenderer` 自 r163 起仅支持 WebGL 2， 需要兼容方案时应独立验证核心功能与真实绘制。纹理、模型、解码器与 WASM 须分别符合容器能力。 [Three.js · WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) · [§5 图形能力及降级](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/webgl-boundaries.md)

### 依赖升级前后的验收顺序

1. 在目标容器跑最小功能，检查外置经典脚本、控制台 CSP 错误和资源缺失。把运行时、插件、渲染后端和资源格式记录成同一组版本。
2. 加入真实首屏与主要操作，检查运行库是否把资源交给受限的请求接口，或默认从 CDN 加载解码器、字体和其他依赖。按已支持的来源改写。
3. 分别测首次挂载、重复进入、切换场景与退出，检查监听、计时器、渲染循环和 GPU 资源是否按所有权释放。

### 案例：组件库拖慢首屏

保持同样的表单和搜索功能，比较全量注册与按需引入。先看入口产物中是否仍有未使用的主题、图标和组件，
再对比首屏绘制、首次输入响应与页面切换。若差异主要出在列表更新，再减少节点和重复计算。
