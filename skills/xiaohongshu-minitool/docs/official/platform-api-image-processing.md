# 图像处理（内测）

人物抠图、肤色识别、人体姿态识别、人脸关键点识别、三维人脸、人体网格、宠物识别（客户端 9.56+）。

[网页原文](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-image-processing)

## 3.23 图像处理（内测）

从照片中抠出人物、给证件照换底色，或标出人脸、身体和宠物的位置。

选图、预览和保存图片都可以独立使用。需要抠出人物、定位五官或识别宠物时，再调用图像处理接口。

### 客户端要求

**图像处理需要小红书 9.56 及以上版本。** 内测期间，满足版本要求的客户端也可能无法使用部分效果。请先按[客户端版本判断](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version.md)检查版本，再检查所需方法是否存在，调用时处理失败回调或捕获异常。

### 版本兼容与异常处理

| 遇到的情况 | 小工具如何处理 | 提示示例 |
| --- | --- | --- |
| 低于 9.56 | 跳过图像处理，保留原图和手动编辑入口 | 请更新小红书后再使用此效果 |
| 无法确认版本 | 暂停调用，允许用户稍后重试 | 暂时无法确认小红书版本，请稍后再试 |
| 方法不存在，或接口返回 `17003` | 仅停用受影响的效果。例如，自动定位不可用时仍允许手动摆放贴纸 | 暂时无法自动定位，请手动摆放贴纸 |
| 准备失败、处理失败或超时 | 结束等待，保留原图，恢复操作按钮。用户重试时从 `prepareAlgorithm` 开始，不要循环重试 | 图片处理失败，请重试 |

自动抠图失败时，提示“暂时无法抠图”，让用户返回编辑或选择其他效果。保留原图供用户继续编辑，避免把原图当作抠图结果导出。

### 选择想实现的效果

| 功能 | 适合做什么 | 返回的内容 |
| --- | --- | --- |
| 人物抠图（人体分割） | 给证件照换底色、制作透明人像贴纸 | 人物所在区域和轮廓 |
| 肤色识别（皮肤分割） | 单独给皮肤区域调色 | 皮肤所在区域 |
| 人体姿态识别 | 在全身照上标记身体姿势 | 人体位置和关键点 |
| 人脸关键点识别 | 定位五官，给自拍加贴纸 | 人脸位置、关键点和朝向 |
| 三维人脸 | 在独立画布上绘制人脸线框 | 面部顶点和三角形连接关系 |
| 人体网格 | 在照片上标注人体位置，或制作三维人体效果 | 平面坐标、三维顶点和相机参数 |
| 宠物识别 | 识别照片中的宠物，给宠物加贴纸 | 类别编号、位置和关键点 |

**图片识别不会改变原图。** 例如，给证件照换底色时，小工具先根据识别结果抠出人物，再把人物放到新背景上。宠物识别只提供位置和关键点等信息，无法直接抠出宠物。

### 图片要求

将当前小工具可读取的本地图片路径传给 `runAlgorithm` 的 `input.filePath`。已有有效路径时可以直接使用。网络地址、base64 和相册里的 `assetId` 不能直接填入。

支持 JPEG、PNG、WebP，文件大小不超过 12 MiB，宽和高各为 1–1536 像素。从相册选图时，可用 `chooseMedia` 的 `imageConfig` 限制导出尺寸。拿到文件后仍需检查大小和尺寸。

### 调用图像处理接口

在小红书小工具中，通过 `window.xhs.miniTool` 依次准备、处理图片和释放资源。三个步骤使用相同的 `algorithmId`，它表示你选择的功能。通用参数和回调方式见 [miniTool 调用约定](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention.md)。

| 步骤 | 方法 | 必填参数 | 成功结果 |
| --- | --- | --- | --- |
| 准备 | `prepareAlgorithm` | `{ algorithmId }` | `status` 为 `"ready"`，可以开始处理 |
| 处理图片 | `runAlgorithm` | `{ algorithmId, input: { filePath } }` | `status` 为 `"success"`，从 `outputs` 读取结果 |
| 释放资源 | `releaseAlgorithm` | `{ algorithmId }` | `errMsg` 为 `"releaseAlgorithm:ok"` |

`algorithmId` 和 `input.filePath` 均为字符串。成功时返回 `algorithmId` 和 `errMsg`，其中 `errMsg` 的格式为 `<方法名>:ok`。失败时读取 `errCode` 和 `errMsg`。

示例使用 Promise。也可以将 `success`、`fail`、`complete` 回调与 `algorithmId` 放在同一层。传入任一回调后，方法返回 `undefined`。

#### 功能名称与参数

下表中的 `data` 指 `outputs.data`。使用哪一项功能，就读取对应的结果字段。

| 功能 | `algorithmId` | 结果字段 |
| --- | --- | --- |
| 人物抠图 | `body` | `outputs.artifact`、`data.contours` |
| 肤色识别 | `skin` | `outputs.artifact` |
| 人体姿态识别 | `pose` | `data.poses` |
| 人脸关键点识别 | `face` | `data.faces` |
| 三维人脸 | `face3d` | `data.face3ds` |
| 人体网格 | `mesh` | `data.meshes` |
| 宠物识别 | `pet` | `data.pets` |

### 快速接入

以下示例使用已有的本地图片路径 `filePath`。将下面的函数放入包内的 `app.js`。在异步函数中先用 `const { api } = await getImageApi()` 检查版本和接口，再用 `const outputs = await runImage(api, "body", filePath)` 获取人物遮罩。识别宠物时，将 `"body"` 换为 `"pet"`，读取 `outputs.data.pets`。

`getImageApi` 和 `runImage` 是示例定义的函数。请用 `try...catch` 处理调用失败。下方完整示例会在选图取消时保留上一次的结果，处理失败时保留本次选择的原图。

```js
// 只把示例中写好的提示展示给用户。
class ImageTip extends Error {}

async function getImageApi() {
  const xhs = window.xhs;
  const api = xhs && xhs.miniTool;
  function readVersion(options) {
    const value = options && options.miniToolEnv && options.miniToolEnv.buildVersion;
    if (typeof value !== "number" && typeof value !== "string") return null;
    if (!/^[1-9]\d{6,}$/.test(String(value))) return null;
    const build = Number(value);
    return Number.isSafeInteger(build) ? Math.floor(build / 1000) : null;
  }

  let version = readVersion(xhs && xhs.launchOptions);
  if (version === null && api && typeof api.getLaunchOptions === "function") {
    try {
      version = readVersion(await api.getLaunchOptions());
    } catch (error) {
      // 未能读取版本时，不调用图像处理接口。
    }
  }
  if (version === null) throw new ImageTip("暂时无法确认小红书版本，请稍后再试");
  // 忽略编译序号后，9.56.0 对应 9560。
  if (version < 9560) throw new ImageTip("请更新小红书后再使用此效果");

  const names = ["prepareAlgorithm", "runAlgorithm", "releaseAlgorithm"];
  if (!api || !names.every(name => typeof api[name] === "function")) {
    throw new ImageTip("此功能暂不可用，请尝试其他功能");
  }
  return { api, version };
}

async function runImage(api, algorithmId, filePath) {
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new ImageTip("请重新选择照片");
  }
  let ready;
  try {
    ready = await api.prepareAlgorithm({ algorithmId });
  } catch (error) {
    // 准备阶段尚未传入图片，保留错误码供排查。
    const tip = new ImageTip("当前效果暂不可用，请稍后再试");
    tip.stage = "prepareAlgorithm";
    tip.errCode = error && error.errCode;
    tip.cause = error;
    throw tip;
  }
  try {
    if (!ready || ready.algorithmId !== algorithmId || ready.status !== "ready") throw new ImageTip("当前效果暂不可用，请稍后再试");
    const result = await api.runAlgorithm({ algorithmId, input: { filePath } });
    if (!result || result.algorithmId !== algorithmId || result.status !== "success") throw new ImageTip("图片处理未完成，请重试");
    if (!result.outputs || !result.outputs.data || result.outputs.data.algorithm !== algorithmId) {
      throw new ImageTip("未能获取所选功能的结果，请重试");
    }
    return result.outputs;
  } finally {
    try {
      await api.releaseAlgorithm({ algorithmId });
    } catch (error) {
      // 单独处理释放异常，保留处理结果或原始错误。
      console.warn("releaseAlgorithm", algorithmId, error && error.errCode);
    }
  }
}
```

### 如何判断有没有识别到内容

`status: "success"` 表示图片处理完成。照片里可能没有要找的人或宠物，这也属于正常结果。

- **人物抠图和肤色识别**会返回一张遮罩，记录图片中哪些区域需要保留或上色。如果遮罩为空或完全透明，提示用户换一张照片。
- **其余五种功能**返回的是位置、关键点或网格数据。请检查上表中对应的数组。例如，`data.pets.length` 为 2 表示识别到两只宠物，即使 `outputs.artifact.length` 为 0 也可以标出关键点。

#### 通用结果字段

| 字段 | 说明 |
| --- | --- |
| `outputs.data.algorithm` | 本次处理使用的功能标识 |
| `outputs.data.inputWidth`、`inputHeight` | 实际处理的图片宽、高，单位为像素 |
| `outputs.data.outputCount` | 人物抠图和肤色识别返回遮罩字节数，其余功能返回识别到的目标数量 |
| `outputs.data.artifactWidth`、`artifactHeight`、`artifactChannels` | 附件图像的宽、高、通道数，无图像附件时均为 0 |
| `outputs.data.elapsedMs` | 图片处理耗时，单位为毫秒。实际等待时间还包括选图、准备和绘制 |
| `outputs.artifact` | 独立的 `Uint8Array`，无附件时长度为 0 |

#### 位置、关键点和网格

| 功能 | 每个识别结果包含的字段 |
| --- | --- |
| 人体姿态识别（`pose`） | `points` 为一组 `[x, y]`，与 `scores`、`valids` 按下标对应。跳过 `valids[i] === 0` 的点 |
| 人脸关键点识别（`face`） | `id`、`score`、`landmarks`、`eulers`。关键点每两个数字组成一对，`eulers` 为姿态角 |
| 宠物识别（`pet`） | `class` 为类别编号，`score` 为置信度，`landmarks` 每两个数字组成一对 |
| 三维人脸（`face3d`） | `vertices` 和 `transformedVertices` 每三个数字组成一个顶点，`triangles` 每三个索引组成一个三角形，`rotation` 为旋转矩阵。没有识别到人脸时，`dependencyFaces` 可能为 0，返回结果中也可能没有 `face3ds` |
| 人体网格（`mesh`） | `points` 为二维点，`vertices` 每三个数字组成一个三维顶点，`camera` 提供相机平移参数，`score` 表示置信度 |

#### 人物和皮肤所在的区域

`body` 和 `skin` 的遮罩宽高分别为 `data.maskWidth` 和 `data.maskHeight`。每个像素占一个字节，0 表示完全透明，255 表示完全不透明。人物抠图还提供 `data.contours`，每条轮廓由一组 `[x, y]` 点构成。

- `data.foreground` 统计遮罩值大于等于 128 的像素数。即使这个计数为 0，遮罩中也可能有半透明像素。
- `data.background` 统计遮罩值等于 0 的像素数。遮罩值为 1–127 的像素不计入这两项统计。
- `data.meanAlpha` 是所有遮罩值的平均数。绘制时使用每个像素原本的遮罩值，保留半透明边缘。

### 在照片上显示处理效果

#### 让标注对齐原图

将画布（Canvas）的宽高设为原图尺寸，按相同方向把照片和标注画在一起。用 CSS 缩放整张画布时，关键点就会和照片一起缩放。每次换图先清空画布，避免留下上一张照片的标注。

示例以输入图像为参照。二维标注使用像素坐标，左上角为原点，水平向右、垂直向下。接入时用目标客户端返回的样本校对方向。不要凭数值大小推断坐标单位。

例如，1200 × 800 的照片在 300 × 300 的区域内等比居中显示，缩放系数为 0.25，上下各留 50 像素。图中的点 `[600, 400]` 显示在 `[150, 150]`。若用单独一层标注，按 `[x * scale + offsetX, y * scale + offsetY]` 换算。居中完整展示取两个边长比例的较小值，居中裁剪取较大值。使用下方示例的共用画布时无需再做这次换算。

#### 标出人物、五官和宠物的位置

`pose`、`mesh` 读取 `points`，`face`、`pet` 读取 `landmarks`。示例同时支持 `[[x, y], …]` 和 `[x, y, …]`。下标用于对应 `valids` 和 `scores`，先保留下标，再跳过无效点。

例如，若 `valids = [1, 0, 1]`，只画第一个和第三个点。

- 画**人体骨架**时，先确认关节编号和连接关系，连线两端都应有效。依次连接所有点可能把无关关节连在一起。
- 添加**人脸或宠物贴纸**时，可以先给点标注下标，核对眼睛等位置后再放贴纸。已确认的两个眼部锚点可用中点定位、点间距离定宽、`Math.atan2(y2 - y1, x2 - x1)` 确定旋转角。不要自行指定眼睛下标或将 `class` 解释为具体品种。
- 预览**人体网格**时，示例会在原图上标出各个点。要画出三维人体，还需要知道人体各点如何连接、如何映射到画面上。请勿套用人脸的连接方式。

#### 抠出人物或高亮皮肤区域

用 `maskWidth × maskHeight` 还原单通道数据，核对附件描述后再缩放到整张输入图。人物抠图保留原图颜色，最终透明度为 `原图 Alpha × 遮罩值 / 255`。肤色预览给命中区域覆盖半透明绿色，便于查看边界。

- 要**换底色**，在 `applyMask` 之后保存画笔状态，将合成方式改为 `destination-over`，填满背景色并恢复状态。若要保留透明背景，跳过填色。
- 要**查看灰度**，另建画布，将同一个遮罩值写入 R、G、B，Alpha 固定为 255。灰度预览能显示软边缘。
- 要**描人物外轮廓**，逐条遍历 `data.contours || []`，每条轮廓单独起笔，用 `moveTo` 定位第一个有效点，再用 `lineTo` 连接其余点，最后 `closePath()` 和 `stroke()`。若轮廓坐标已对应输入图，直接叠加即可。若明确对应遮罩图，则先分别乘以 `inputWidth / maskWidth`、`inputHeight / maskHeight`。保持轮廓层与透明抠图分开，避免把辅助线带进导出的图片。

#### 绘制三维人脸线框

`face3d` 单独绘制。示例将每个顶点的 X、Y 等比缩放并居中，保留 X 向右、Y 向下的方向，按三角形索引连线。每张脸占一格。Z 值、相机标定和深度遮挡均未参与，预览只用于检查线框形状，不能据此确定人脸在原图中的位置。

#### WebGL 不可用时如何预览

下方示例用 Canvas 2D 预览全部七种功能的结果，包括 `face3d` 的人脸线框和 `mesh` 的人体二维标注。如果你自行用 WebGL 实现预览，绘制失败时可以复用已有的识别结果。

- **设备不支持 WebGL，或创建上下文失败**。如果 `getContext` 返回 `null` 或抛出异常，用另一张画布获取 `2d` 上下文。用已有的关键点或顶点绘制二维标注或人脸线框，无需重新识别。
- **二维画布也无法创建或绘制失败时**，保留原图，提示用户暂时无法预览处理效果，并允许重新尝试。

#### 预览排查

- **有数据但画面没变化**时，检查是否执行了对应绘制函数。检测结果应读取目标列表，不依赖附件长度。三维人脸使用独立画布。
- **标注偏移或上下颠倒**时，先核对图片解码方向、是否镜像、实际输入尺寸，再检查是否对点和图做了两次缩放。三维示例保持 Y 轴向下。
- **识别成功却看不到原图**时，确认 `Image.src` 能否读取这张照片的临时路径。如果无法预览，仍可显示识别数量。需要导出图片时，请在目标设备上验证画布能否读取像素并导出。

### 批量处理和常见问题

- **对多张照片使用同一功能**时，将准备和释放移到循环外。在循环内逐张等待 `runAlgorithm` 完成，最后在 `finally` 中释放。请等上一张处理完再提交下一张。
- **切换图片或离开页面**时，使旧任务失效，避免迟到结果覆盖新图。重新进入后再次准备。
- **定位问题**时，先确认失败发生在选图、准备、处理、预览、合成还是释放资源这一步。不要将原图、完整路径或遮罩内容写入日志。

| 错误码 | 处理建议 |
| --- | --- |
| `10001` | 准备失败时检查 `algorithmId` 和资源配置，保留原图。处理失败时检查图片路径、格式、文件大小和尺寸 |
| `17001` | 准备尚未完成，用相同的 `algorithmId` 重新准备 |
| `17002` | 等待当前操作结束，避免并发重试 |
| `17003` | 所选功能暂不可用，保留原图，让用户选择其他功能 |
| `17004` | 准备失败时稍后重试。处理失败时检查图片路径是否有效，必要时重新选图 |
| `17005` | 准备失败，可重新调用 `prepareAlgorithm` |
| `17006` | 图片处理失败。保留错误信息，提示重试，避免误报为未识别到内容 |
| `17007`、`17008` | 超时或中断，恢复操作入口，丢弃过期结果，下次重新准备 |

若收到其他错误码，记录失败步骤、`algorithmId`、错误码、已移除敏感信息的错误描述和耗时。

### 与其他能力组合使用（可选）

- 用 `chooseMedia` 选取照片后，可以直接预览。用户想**给证件照换底色**时，再用 `tempFiles[0].tempFilePath` 调用人物抠图（`body`），用返回的遮罩合成新背景。
- **给画布中的宠物加贴纸**时，用户可以手动摆放。若要自动定位，用 [`writeTempFile`](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-write-temp-file.md) 将画布导出的图片写成临时文件，再用返回的 `filePath` 调用宠物识别（`pet`），按关键点绘制贴纸。
- **保存或发布图片**时，可以直接使用原图。若想保留处理效果，先把效果绘制到画布上，再导出合成后的图片。

### 完整示例 · 从相册选图并预览效果

本示例额外使用 [chooseMedia 选材](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-choose-media.md) 从相册选图，需要小红书 **9.59.0 及以上版本**。小红书 9.56 至 9.58 可用已有的本地图片路径按「快速接入」处理。没有可用路径时，提示用户更新小红书后再从相册选图。

把下面的 HTML 保存为 `index.html`。在同一目录创建 `app.js`，先放入「快速接入」中的全部代码，再追加本节的 JavaScript。

选择想看的效果，点击「选图并预览效果」。可以用全身照标出身体姿势，用正脸照查看五官位置，或从猫狗照片中识别宠物。每次只处理一张照片，导出时将宽和高分别限制在 1536 像素以内。取消选图（`10102`）时保留上次结果。

#### 页面内容（`index.html`）

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>图像处理</title>
</head>
<body>
<label>选择效果
  <select id="algorithm">
    <option value="pet">宠物识别</option>
    <option value="face">人脸关键点识别</option>
    <option value="pose">人体姿态识别</option>
    <option value="mesh">人体网格</option>
    <option value="face3d">三维人脸</option>
    <option value="body">人物抠图</option>
    <option value="skin">肤色识别</option>
  </select>
</label>
<button id="pick" type="button">选图并预览效果</button>
<div id="preview"></div>
<p id="message" role="status"></p>
<script src="./app.js"></script>
</body>
</html>
```

#### 选图和预览（`app.js`）

```js
async function selectPath(api, version) {
  // 仅此示例的相册选图步骤需要 9.59.0 及以上版本。
  if (version < 9590) throw new ImageTip("请更新小红书后再从相册选图");
  if (typeof api.chooseMedia !== "function") throw new ImageTip("暂时无法从相册选图");
  let result;
  try {
    result = await api.chooseMedia({
      mediaTypes: ["image"], minSelectCount: 1, maxSelectCount: 1,
      imageConfig: { maxWidth: 1536, maxHeight: 1536 }
    });
  } catch (error) {
    if (error && Number(error.errCode) === 10102) return null;
    throw new ImageTip("暂时无法从相册选图，请重试");
  }
  const file = result && result.tempFiles && result.tempFiles[0];
  if (!file || !file.tempFilePath) throw new ImageTip("没有选到照片，请重新选择");
  if (file.size > 12 * 1024 * 1024 || file.width > 1536 || file.height > 1536) {
    throw new ImageTip("图片过大，请换图或缩小后重试");
  }
  return file.tempFilePath;
}

function loadPhoto(filePath) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("当前环境无法预览原图"));
    image.src = filePath;
  });
}

const pick = document.getElementById("pick");
const algorithm = document.getElementById("algorithm");
const preview = document.getElementById("preview");
const canvas = document.createElement("canvas");
const message = document.getElementById("message");
let revision = 0;

function showPreview(node) {
  preview.textContent = "";
  if (node) {
    node.style.maxWidth = "100%";
    preview.appendChild(node);
  }
}

window.addEventListener("pagehide", () => {
  revision++;
  pick.disabled = algorithm.disabled = false;
  message.textContent = "";
  showPreview(null);
  canvas.width = canvas.height = 0;
});

pick.addEventListener("click", async () => {
  if (pick.disabled) return;
  const current = ++revision;
  const id = algorithm.value;
  pick.disabled = algorithm.disabled = true;
  try {
    const { api, version } = await getImageApi();
    if (current !== revision) return;
    const filePath = await selectPath(api, version);
    if (current !== revision || !filePath) return;
    message.textContent = "正在处理图片…";
    const image = await loadPhoto(filePath).catch(() => null);
    if (current !== revision) return;
    // 先展示可读取的原图，效果绘制完整后再替换。
    showPreview(image);
    const outputs = await runImage(api, id, filePath);
    if (current !== revision) return;
    const label = algorithm.options[algorithm.selectedIndex].text;
    message.textContent = label + " · " + previewResult(image, outputs);
  } catch (error) {
    if (current !== revision) return;
    const code = Number(error && error.errCode);
    const tips = {
      17001: "此效果尚未准备好，请重试",
      17002: "上一张照片还在处理中，请稍后再试",
      17003: "此功能暂不可用，请尝试其他功能",
      17005: "暂时无法启用此效果，请稍后重试",
      17006: "图片处理失败，请重试",
      17007: "处理时间过长，请重试",
      17008: "处理已中断，请重试"
    };
    const stage = (error && error.stage) || "runAlgorithm";
    if (stage === "runAlgorithm") {
      tips[10001] = "请换一张符合大小和格式要求的照片";
      tips[17004] = "暂时无法读取照片，请重新选择";
    }
    if (code) console.warn(stage, id, code);
    message.textContent = tips[code] || (error instanceof ImageTip
      ? error.message : "图片处理失败，请重试");
  } finally {
    if (current === revision) pick.disabled = algorithm.disabled = false;
  }
});

// 识别已经成功。画布不可用时，仍可显示识别数量。
function previewResult(image, outputs) {
  const { algorithm: id, outputCount } = outputs.data;
  try {
    const text = renderResult(canvas, image, outputs);
    if (canvas.width > 0) showPreview(canvas);
    return text;
  } catch (error) {
    if (error instanceof ImageTip) throw error;
    const summary = id === "body" || id === "skin"
      ? "照片已处理" : describePeopleOrPets(id, outputCount);
    return summary + "。暂时无法预览效果，请选择其他效果";
  }
}

function context2D(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建画布");
  return ctx;
}

// 按所选效果绘制结果。
function renderResult(canvas, image, outputs) {
  const data = outputs.data;
  const id = data.algorithm;
  // 只有成功绘制的画布才会替换原图。
  canvas.width = canvas.height = 0;
  if (id === "face3d") {
    const faces = data.face3ds || [];
    if (!Array.isArray(faces) || faces.length !== data.outputCount) {
      throw new ImageTip("无法绘制人脸，请换一张正脸照重试");
    }
    return drawFaces3D(canvas, faces);
  }

  const groups = { pose: "poses", face: "faces", pet: "pets", mesh: "meshes" };
  const items = data[groups[id]] || [];
  const isMask = id === "body" || id === "skin";
  if (!isMask && !groups[id]) throw new ImageTip("暂时无法展示这个效果");
  if (!isMask && (!Array.isArray(items) || items.length !== data.outputCount)) {
    throw new ImageTip("未能显示识别结果，请重试");
  }
  const mask = isMask ? makeMask(outputs, id === "skin") : null;
  const missing = id === "body" ? "没有找到人物，请换一张照片" : "没有找到皮肤区域，请换一张照片";
  if (isMask && !mask) return missing;
  if (!image) {
    if (isMask) return "已处理照片，但原图无法预览";
    return describePeopleOrPets(id, items.length) + "。原图无法预览";
  }

  const w = data.inputWidth, h = data.inputHeight;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 ||
      w > 1536 || h > 1536) throw new ImageTip("无法读取照片尺寸，请重新选图");
  if (w !== image.naturalWidth || h !== image.naturalHeight) {
    return "标注和原图无法对齐，请重新选图";
  }
  canvas.width = w;
  canvas.height = h;
  const ctx = context2D(canvas);
  ctx.drawImage(image, 0, 0, w, h);
  if (isMask) {
    applyMask(ctx, mask, id);
    return id === "body" ? "已生成抠图预览" : "已生成肤色识别预览";
  }
  items.forEach(item => drawTarget(ctx, item));
  return describePeopleOrPets(id, items.length);
}

function describePeopleOrPets(id, count) {
  if (id === "pet") return count ? "识别到 " + count + " 只宠物" : "没有找到宠物，请试试猫狗正脸照";
  if (id === "face" || id === "face3d") return count ? "识别到 " + count + " 张人脸" : "没有找到人脸，请试试正脸照";
  return count ? "识别到 " + count + " 个人" : "没有找到人物，请试试全身照";
}

// 在原图上标注有效的关键点。
function drawTarget(ctx, item) {
  const unit = Math.max(1.5, ctx.canvas.width / 220);
  ctx.save();
  const points = item.points || item.landmarks || [];
  const paired = points.some(Array.isArray);
  const count = paired ? points.length : Math.floor(points.length / 2);
  ctx.fillStyle = "#eb376c";
  for (let i = 0; i < count; i++) {
    if (item.valids && item.valids[i] === 0) continue;
    const pair = paired ? points[i] : [points[2 * i], points[2 * i + 1]];
    if (!pair || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) continue;
    ctx.beginPath();
    ctx.arc(pair[0], pair[1], unit, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

// 把单通道遮罩转换为透明度或绿色高亮。
function makeMask(outputs, tint) {
  const { data, artifact } = outputs;
  if (!(artifact instanceof Uint8Array)) throw new ImageTip("无法显示处理效果，请重新选图");
  if (data.outputCount === 0 && artifact.length === 0) return null;
  const w = data.maskWidth == null ? data.artifactWidth : data.maskWidth;
  const h = data.maskHeight == null ? data.artifactHeight : data.maskHeight;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 ||
      (data.artifactWidth != null && data.artifactWidth !== w) ||
      (data.artifactHeight != null && data.artifactHeight !== h) ||
      data.artifactChannels !== 1 || artifact.length !== w * h ||
      data.outputCount !== artifact.length) throw new ImageTip("无法显示处理效果，请重新选图");
  if (!artifact.some(value => value > 0)) return null;
  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const ctx = context2D(mask);
  const pixels = ctx.createImageData(w, h);
  for (let i = 0; i < artifact.length; i++) {
    const k = 4 * i;
    if (tint) {
      pixels.data[k + 1] = 215;
      pixels.data[k + 2] = 164;
    }
    pixels.data[k + 3] = tint ? Math.round(artifact[i] * 0.65) : artifact[i];
  }
  ctx.putImageData(pixels, 0, 0);
  return mask;
}

function applyMask(ctx, mask, id) {
  ctx.save();
  ctx.globalCompositeOperation = id === "body" ? "destination-in" : "source-over";
  ctx.drawImage(mask, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

// 绘制独立的人脸线框，保持原始顶点编号。
function drawFaces3D(canvas, faces) {
  if (!faces.length) return "没有找到人脸，请试试正脸照";
  const cols = Math.ceil(Math.sqrt(faces.length));
  const rows = Math.ceil(faces.length / cols);
  const cell = Math.max(1, Math.floor(720 / cols));
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = context2D(canvas);
  ctx.strokeStyle = "rgba(25,142,132,0.55)";
  ctx.fillStyle = "#197f76";
  ctx.lineWidth = 0.8;
  let shown = 0;
  faces.forEach((face, index) => {
    const v = face.vertices || [], tri = face.triangles || [];
    const points = [];
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (let i = 0; i + 2 < v.length; i += 3) {
      const x = v[i], y = v[i + 1];
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(v[i + 2])) continue;
      points[i / 3] = [x, y]; // 保留原始顶点编号，跳过坏点时不能重排。
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    if (!points.length) return;
    const scale = 0.82 * cell / Math.max(right - left, bottom - top, 1e-6);
    const cx = (index % cols + 0.5) * cell;
    const cy = (Math.floor(index / cols) + 0.5) * cell;
    const xy = points.map(([x, y]) => [
      cx + (x - (left + right) / 2) * scale,
      cy + (y - (top + bottom) / 2) * scale
    ]);
    ctx.beginPath();
    for (let i = 0; i + 2 < tri.length; i += 3) {
      if (!Number.isInteger(tri[i]) || !Number.isInteger(tri[i + 1]) ||
          !Number.isInteger(tri[i + 2])) continue;
      const a = xy[tri[i]], b = xy[tri[i + 1]], c = xy[tri[i + 2]];
      if (!a || !b || !c) continue;
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.closePath();
    }
    ctx.stroke();
    xy.forEach(([x, y]) => ctx.fillRect(x - 1, y - 1, 2, 2));
    shown++;
  });
  if (!shown) throw new ImageTip("无法绘制人脸，请换一张正脸照重试");
  return "已绘制 " + shown + " 张人脸的线框";
}
```
