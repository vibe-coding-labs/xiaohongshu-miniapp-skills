#!/usr/bin/env node
// Mock 行为自测：在 Node 里用 vm 加载 scripts/lib/dev-mock.js，按官方文档语义验证
// 版本门槛、参数校验、Promise/回调双形态、失败注入与降级路径。
//
// 用法：node scripts/test-mock.mjs
// 退出码：0 全部通过；1 有失败。

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import vm from 'node:vm'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const MOCK_PATH = join(HERE, 'lib', 'dev-mock.js')
const source = await readFile(MOCK_PATH, 'utf8')

let failures = 0
let total = 0

function check(name, condition, detail) {
  total += 1
  if (condition) {
    console.log('PASS ' + name)
  } else {
    failures += 1
    console.log('FAIL ' + name + (detail ? ' — ' + detail : ''))
  }
}

async function loadMock(config) {
  const sandbox = {
    __MINITOOL_DEV_CONFIG__: config,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    Promise,
    Error,
    Math,
    Date,
    JSON,
    Object,
    Array,
    String,
    Number,
    isFinite,
    Infinity,
    NaN,
    Buffer
  }
  sandbox.window = sandbox
  sandbox.self = sandbox
  const context = vm.createContext(sandbox)
  vm.runInContext(source, context, { filename: 'dev-mock.js' })
  return sandbox
}

function maybeAsync(value) {
  return Promise.resolve(value)
}

async function expectFailure(promiseOrValue) {
  try {
    await maybeAsync(promiseOrValue)
    return null
  } catch (error) {
    return error
  }
}

// ---- 1. 全版本客户端（current）----
{
  const win = await loadMock({ clientVersion: 'current', panel: false })
  const xhs = win.xhs
  check('current: 注入 window.xhs', !!xhs)
  check('current: 注入 miniTool', !!xhs.miniTool)
  check('current: 注入 AI', !!xhs.AI)
  check('current: launchOptions 带 buildVersion', typeof xhs.launchOptions.miniToolEnv.buildVersion === 'number')
  check('current: launchOptions 带 userDataPath', xhs.launchOptions.miniToolEnv.userDataPath === 'xhsfile://usr')
  check('current: capsule >= 9.55 存在', xhs.launchOptions.miniToolEnv.windowInfo.menuButtons.capsule !== null)

  const winInfo = await xhs.miniTool.getWindowInfo()
  check('current: getWindowInfo errMsg', winInfo.errMsg === 'getWindowInfo:ok')
  check('current: getWindowInfo capsule 矩形', winInfo.menuButtons.capsule.width > 0)
  check('current: gestureArea 全 0（胶囊容器）', winInfo.gestureArea.width === 0)

  // 保存图片：合法 data:
  await xhs.miniTool.saveImageToPhotosAlbum({ filePath: 'data:image/png;base64,AAAA' })
  check('current: saveImage 合法 data: 成功', true)
  const badMedia = await expectFailure(xhs.miniTool.saveImageToPhotosAlbum({ filePath: 'https://evil.example/a.png' }))
  check('current: saveImage 网络地址被拒', badMedia && badMedia.errCode === 10001)

  // 回调形态
  let callbackSeen = false
  const returnValue = xhs.miniTool.saveImageToPhotosAlbum({
    filePath: 'data:image/png;base64,BBBB',
    success(res) { callbackSeen = res.errMsg === 'saveImageToPhotosAlbum:ok' }
  })
  check('current: 传回调时返回 undefined', returnValue === undefined)
  await new Promise((r) => setTimeout(r, 5))
  check('current: success 回调收到 ok', callbackSeen)

  // Storage
  await xhs.miniTool.setStorage({ key: 'k', data: JSON.stringify({ a: 1 }) })
  const got = await xhs.miniTool.getStorage({ key: 'k' })
  check('current: Storage 读回 JSON 字符串', got.data === '{"a":1}')
  const missing = await xhs.miniTool.getStorage({ key: 'nope' })
  check('current: Storage 缺 key 返回空串（iOS 语义）', missing.data === '')
  const info = await xhs.miniTool.getStorageInfo()
  check('current: getStorageInfo keys/limit', Array.isArray(info.keys) && info.limitBytes === 10 * 1024 * 1024)
  const badJson = await expectFailure(xhs.miniTool.setStorage({ key: 'k2', data: { a: 1 } }))
  check('current: setStorage 非字符串 data 被拒', badJson && badJson.errCode === 10001)

  // postNote 参数校验
  const mediaErr = await expectFailure(xhs.miniTool.postNote({ mediaInfo: { image_resources: [{ url: 'http://a/b.png' }] } }))
  check('current: postNote 网络图片被拒', mediaErr && mediaErr.errCode === 10001)
  const titleErr = await expectFailure(xhs.miniTool.postNote({ title: 'x'.repeat(21), mediaInfo: { image_resources: [{ url: 'data:image/png;base64,AAAA' }] } }))
  check('current: postNote 标题超 20 字被拒', titleErr && titleErr.errCode === 10001)
  await xhs.miniTool.postNote({ content: 'hi', mediaInfo: { image_resources: [{ url: 'data:image/png;base64,AAAA' }] } })
  check('current: postNote 合法调用成功', true)

  // 文件系统
  await xhs.miniTool.writeFile({ filePath: 'xhsfile://usr/a.json', data: '{"n":1}', encoding: 'utf8' })
  const read = await xhs.miniTool.readFile({ filePath: 'xhsfile://usr/a.json', encoding: 'utf8' })
  check('current: writeFile/readFile 往返', read.data === '{"n":1}' && read.eof === true)
  const outside = await expectFailure(xhs.miniTool.writeFile({ filePath: 'xhsfile://other/a', data: 'x', encoding: 'utf8' }))
  check('current: 文件系统拒绝 userDataPath 之外', outside && outside.errCode === 10001)

  // 云存储
  const added = await xhs.miniTool.addCloudStorage({ collection: 'todos', items: [{ content: { text: 'a' } }] })
  check('current: addCloudStorage 返回 id/status', added.data[0].status === 'SUCCESS' && /^[0-9a-f]{24}$/.test(added.data[0].id))
  const queried = await xhs.miniTool.queryCloudStorage({ collection: 'todos' })
  check('current: queryCloudStorage 命中', queried.items.length === 1 && queried.items[0].content.text === 'a')
  const badContent = await expectFailure(xhs.miniTool.addCloudStorage({ collection: 'todos', items: [{ content: 'str' }] }))
  check('current: addCloudStorage content 非对象被拒', badContent && badContent.errCode === 10001)

  // 排行榜
  const scored = await xhs.miniTool.submitScore({ board: 1, score: 12.5 })
  check('current: submitScore 返回历史最高', scored.score === 12.5)
  const scoreErr = await expectFailure(xhs.miniTool.submitScore({ board: 1, score: 2000000 }))
  check('current: submitScore 超范围返回 1004', scoreErr && scoreErr.errCode === 1004)

  // AI
  const model = xhs.AI.createModel('DeepSeek-V4.1-Flash-1017')
  const aiResult = await model.generateText({ messages: [{ role: 'user', content: '写一句文案' }] })
  check('current: AI 返回 choices[0].message.content', !!aiResult.choices[0].message.content)
}

// ---- 2. 低版本客户端 9.42.0 ----
{
  const win = await loadMock({ clientVersion: '9.42.0', panel: false })
  const miniTool = win.xhs.miniTool
  check('9.42: saveImage 存在', typeof miniTool.saveImageToPhotosAlbum === 'function')
  check('9.42: getWindowInfo 不存在（需 9.49）', typeof miniTool.getWindowInfo === 'undefined')
  check('9.42: Storage 不存在（需 9.46）', typeof miniTool.setStorage === 'undefined')
  check('9.42: share 不存在（需 9.53）', typeof miniTool.share === 'undefined')
  check('9.42: 独立按钮容器 capsule 为 null', win.xhs.launchOptions.miniToolEnv.windowInfo.menuButtons.capsule === null)
  check('9.42: buildVersion 末 3 位为编译序号', win.xhs.launchOptions.miniToolEnv.buildVersion === 9420007)
}

// ---- 3. 版本未知 ----
{
  const win = await loadMock({ clientVersion: 'unknown', panel: false })
  check('unknown: window.xhs 存在但无 buildVersion', win.xhs && win.xhs.launchOptions.miniToolEnv.buildVersion === null)
  check('unknown: 方法照常存在（业务必须自己拒绝）', typeof win.xhs.miniTool.getWindowInfo === 'function')
  const launch = await win.xhs.miniTool.getLaunchOptions()
  check('unknown: getLaunchOptions 拿不到有效版本', launch.miniToolEnv.buildVersion === null)
}

// ---- 4. 无 miniTool / 完全无 xhs ----
{
  const win = await loadMock({ clientVersion: 'current', noMiniTool: true, panel: false })
  check('no-minitool: window.xhs 存在', !!win.xhs)
  check('no-minitool: miniTool 缺失', win.xhs.miniTool === undefined)
  check('no-minitool: launchOptions 仍在', !!win.xhs.launchOptions)

  const win2 = await loadMock({ clientVersion: 'none', panel: false })
  check('none: 完全不注入 window.xhs', win2.xhs === undefined)
}

// ---- 5. 失败注入 ----
{
  const win = await loadMock({
    clientVersion: 'current',
    fail: ['saveImageToPhotosAlbum', 'AI'],
    failCode: { saveImageToPhotosAlbum: 20001 },
    panel: false
  })
  const err = await expectFailure(win.xhs.miniTool.saveImageToPhotosAlbum({ filePath: 'data:image/png;base64,AAAA' }))
  check('fail 注入: saveImage 失败', !!err)
  check('fail 注入: 携带指定 errCode 20001', err && err.errCode === 20001)
  check('fail 注入: 失败回调是纯对象（非 Error）', err && err.name !== 'Error')
  const aiErr = await expectFailure(win.xhs.AI.createModel('DeepSeek-V4.1-Flash-1017').generateText({ messages: [] }))
  check('fail 注入: AI 返回 AI_NOT_ALLOWED', aiErr && aiErr.errMsg === 'AI_NOT_ALLOWED')

  // 失败注入下的回调形态
  let failed = null
  win.xhs.miniTool.saveImageToPhotosAlbum({
    filePath: 'data:image/png;base64,AAAA',
    fail(e) { failed = e }
  })
  await new Promise((r) => setTimeout(r, 5))
  check('fail 注入: fail 回调收到 20001', failed && failed.errCode === 20001)

  // 未注入失败的 API 不受影响
  await win.xhs.miniTool.getWindowInfo()
  check('fail 注入: 其它 API 正常', true)
}

// ---- 6. 陀螺仪监听 ----
{
  const win = await loadMock({ clientVersion: 'current', panel: false })
  const samples = []
  const cb = (data) => samples.push(data)
  win.xhs.miniTool.onGyroscopeChange(cb)
  await win.xhs.miniTool.startGyroscope()
  await new Promise((r) => setTimeout(r, 300))
  await win.xhs.miniTool.stopGyroscope()
  win.xhs.miniTool.offGyroscopeChange(cb)
  check('gyroscope: start 后收到 x/y/z 样本', samples.length > 0 && typeof samples[0].x === 'number')
  check('gyroscope: 监听数据不带 errMsg', samples[0] && !('errMsg' in samples[0]))
  const typeErr = await expectFailure(Promise.resolve().then(() => win.xhs.miniTool.onGyroscopeChange('not-fn')))
  check('gyroscope: 非法回调同步抛 TypeError', typeErr && typeErr.name === 'TypeError')
}

console.log(`\n${total - failures}/${total} 通过`)
if (failures > 0) {
  console.error(`失败 ${failures} 项`)
  process.exit(1)
}
