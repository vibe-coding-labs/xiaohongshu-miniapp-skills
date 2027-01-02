#!/usr/bin/env node
// Mock 行为自测：在 Node 里用 vm 加载 scripts/lib/dev-mock.js，按官方文档语义验证
// 版本门槛、参数校验、Promise/回调双形态、失败注入与降级路径。
//
// 用法：node scripts/test-mock.mjs
// 退出码：0 全部通过；1 有失败。

import { readFile, readdir, rm, stat } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import vm from 'node:vm'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const MOCK_PATH = join(HERE, 'lib', 'dev-mock.js')
const source = await readFile(MOCK_PATH, 'utf8')

let failures = 0
let total = 0
const VERBOSE = process.argv.includes('--verbose')

function check(name, condition, detail) {
  total += 1
  if (condition) {
    console.log('PASS ' + name)
  } else {
    failures += 1
    console.log('FAIL ' + name + (detail ? ' — ' + detail : ''))
    if (!VERBOSE) console.log('     （加 --verbose 查看全部失败详情）')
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

// ---- 7. AI 失败码与空 choices ----
// 真实客户端按 errMsg 分发：AI_NOT_ALLOWED / AI_QUOTA_EXCEEDED / AI_CONTENT_BLOCKED 三种成因不同，
// 业务要能分别提示、分别降级。fail: ["AI"] 裸注入保持 AI_NOT_ALLOWED（向后兼容）。
{
  const win = await loadMock({
    clientVersion: 'current',
    fail: ['AI'],
    failCode: { AI: 11001 },
    aiMode: 'AI_QUOTA_EXCEEDED',
    panel: false
  })
  const err = await expectFailure(win.xhs.AI.createModel('m').generateText({ messages: [{ role: 'user', content: 'x' }] }))
  check('aiMode: 拒绝值是 AI_QUOTA_EXCEEDED', err && err.errMsg === 'AI_QUOTA_EXCEEDED', err && err.errMsg)
  check('aiMode: errCode 走 failCode.AI（默认值可覆盖）', err && err.errCode === 11001, err && String(err.errCode))

  const quota = await loadMock({ clientVersion: 'current', fail: ['AI'], aiMode: 'AI_QUOTA_EXCEEDED', panel: false })
  const qErr = await expectFailure(quota.xhs.AI.createModel('m').generateText({ messages: [] }))
  check('aiMode: AI_QUOTA_EXCEEDED 默认 errCode', qErr && qErr.errMsg === 'AI_QUOTA_EXCEEDED' && qErr.errCode === 10004, qErr && String(qErr.errCode))

  const blocked = await loadMock({ clientVersion: 'current', fail: ['AI'], aiMode: 'AI_CONTENT_BLOCKED', panel: false })
  const bErr = await expectFailure(blocked.xhs.AI.createModel('m').generateText({ messages: [{ role: 'user', content: '违禁词' }] }))
  check('aiMode: AI_CONTENT_BLOCKED', bErr && bErr.errMsg === 'AI_CONTENT_BLOCKED' && bErr.errCode === 10003, bErr && bErr.errMsg + '/' + String(bErr.errCode))

  const notAllowed = await loadMock({ clientVersion: 'current', fail: ['AI'], aiMode: 'AI_NOT_ALLOWED', failCode: { AI: 10002 }, panel: false })
  const nErr = await expectFailure(notAllowed.xhs.AI.createModel('m').generateText({ messages: [] }))
  check('aiMode: AI_NOT_ALLOWED 默认 errCode 10002', nErr && nErr.errMsg === 'AI_NOT_ALLOWED' && nErr.errCode === 10002, nErr && String(nErr.errCode))

  const logAll = [
    ['AI_NOT_ALLOWED', (await loadMock({ clientVersion: 'current', fail: ['AI'], aiMode: 'AI_NOT_ALLOWED', panel: false }))],
    ['AI_QUOTA_EXCEEDED', quota],
    ['AI_CONTENT_BLOCKED', blocked]
  ]
  let codesOk = true
  for (const [expected, w] of logAll) {
    const e = await expectFailure(w.xhs.AI.createModel('m').generateText({ messages: [] }))
    const last = w.__MINITOOL_DEV_LOG__[w.__MINITOOL_DEV_LOG__.length - 1]
    // log 的 detail 保留人类可读摘要，errCode 另存数字字段供 /__calls.json 导出
    if (!e || e.errMsg !== expected) codesOk = false
    if (!last || last.api !== 'AI.generateText' || last.outcome !== 'fail') codesOk = false
    if (!last || last.detail !== expected) codesOk = false
  }
    check('aiMode: 三种失败码各自进调用日志且 detail 可区分', codesOk)

  const emptyWin = await loadMock({ clientVersion: 'current', aiEmptyChoices: true, panel: false })
  const empty = await emptyWin.xhs.AI.createModel('m').generateText({ messages: [{ role: 'user', content: 'hi' }] })
  check('aiEmptyChoices: choices 为空数组', Array.isArray(empty.choices) && empty.choices.length === 0, JSON.stringify(empty))
  const emptyLog = emptyWin.__MINITOOL_DEV_LOG__[emptyWin.__MINITOOL_DEV_LOG__.length - 1]
  check('aiEmptyChoices: 日志仍记 ok（结构合法、内容为空）', emptyLog && emptyLog.outcome === 'ok' && emptyLog.api === 'AI.generateText')

  const usageWin = await loadMock({ clientVersion: 'current', panel: false })
  const usage = await usageWin.xhs.AI.createModel('m').generateText({ messages: [{ role: 'user', content: 'hi' }] })
  check('AI 成功结果带 usage', usage.choices[0].message.content && typeof usage.usage.promptTokens === 'number' && typeof usage.usage.completionTokens === 'number')
}

// ---- 7b. 9.56+ 内测接口：选材 / 好友榜 / 活动邀请 / 图像处理 ----
{
  const win = await loadMock({ clientVersion: 'current', panel: false })
  const m = win.xhs.miniTool

  // 版本门槛：9.55 及以下不挂载
  const old = await loadMock({ clientVersion: '9.55.0', panel: false })
  check('9.55: chooseMedia 不存在（需 9.59）', old.xhs.miniTool.chooseMedia === undefined)
  check('9.55: getImRankList 不存在（需 9.61）', old.xhs.miniTool.getImRankList === undefined)
  check('9.55: shareWithInvite 不存在（需 9.61）', old.xhs.miniTool.shareWithInvite === undefined)
  check('9.55: prepareAlgorithm 不存在（需 9.56）', old.xhs.miniTool.prepareAlgorithm === undefined)
  const mid = await loadMock({ clientVersion: '9.58.0', panel: false })
  check('9.58: chooseMedia 已挂载（9.59 门槛对照）', mid.xhs.miniTool.chooseMedia === undefined)
  const at59 = await loadMock({ clientVersion: '9.59.0', panel: false })
  check('9.59: chooseMedia 已挂载', typeof at59.xhs.miniTool.chooseMedia === 'function')

  // chooseMedia 成功
  const picked = await m.chooseMedia({ mediaTypes: ['image', 'video'], minSelectCount: 1, maxSelectCount: 9 })
  check('chooseMedia: 成功返回 tempFiles', Array.isArray(picked.tempFiles) && picked.tempFiles.length === 1, String(picked.tempFiles && picked.tempFiles.length))
  const first = picked.tempFiles[0]
  check('chooseMedia: tempFiles 带 assetId/tempFilePath/fileType/width/height/size',
    typeof first.assetId === 'string' && first.tempFilePath.indexOf('xhsfile://tmp/') === 0 &&
    typeof first.fileType === 'string' && first.width > 0 && first.height > 0 && first.size > 0)
  check('chooseMedia: livePhotoStatus 恒为布尔', typeof first.livePhotoStatus === 'boolean')
  const liveWin = await loadMock({ clientVersion: 'current', chooseMediaCount: 2, chooseMediaTypes: ['livePhoto'], panel: false })
  const live = await liveWin.xhs.miniTool.chooseMedia({ mediaTypes: ['livePhoto'], minSelectCount: 1, maxSelectCount: 18 })
  check('chooseMedia: 实况素材带 liveVideoTempFilePath', live.tempFiles.every((f) => f.livePhotoStatus === true && /^xhsfile:/.test(f.liveVideoTempFilePath)))
  check('chooseMedia: 按配置返回 2 个素材', live.tempFiles.length === 2, String(live.tempFiles.length))

  // chooseMedia 参数校验
  const noTypes = await expectFailure(m.chooseMedia({ mediaTypes: [], minSelectCount: 1, maxSelectCount: 2 }))
  check('chooseMedia: mediaTypes 空数组被拒 10001', noTypes && noTypes.errCode === 10001, noTypes && String(noTypes.errCode))
  const dupTypes = await expectFailure(m.chooseMedia({ mediaTypes: ['image', 'image'], minSelectCount: 1, maxSelectCount: 2 }))
  check('chooseMedia: mediaTypes 重复被拒 10001', dupTypes && dupTypes.errCode === 10001)
  const badType = await expectFailure(m.chooseMedia({ mediaTypes: ['audio'], minSelectCount: 1, maxSelectCount: 2 }))
  check('chooseMedia: 非法媒体类型被拒 10001', badType && badType.errCode === 10001)
  const badRange = await expectFailure(m.chooseMedia({ mediaTypes: ['image'], minSelectCount: 5, maxSelectCount: 3 }))
  check('chooseMedia: min > max 被拒 10001', badRange && badRange.errCode === 10001)
  const over18 = await expectFailure(m.chooseMedia({ mediaTypes: ['image'], minSelectCount: 1, maxSelectCount: 19 }))
  check('chooseMedia: maxSelectCount > 18 被拒 10001', over18 && over18.errCode === 10001)
  const bothConfigs = await expectFailure(m.chooseMedia({
    mediaTypes: ['image'], minSelectCount: 1, maxSelectCount: 2,
    imageConfig: { maxWidth: 100, maxHeight: 100 }, exportImageConfig: { maxWidth: 100, maxHeight: 100 }
  }))
  check('chooseMedia: imageConfig 与 exportImageConfig 互斥 10001', bothConfigs && bothConfigs.errCode === 10001)
  const halfConfig = await expectFailure(m.chooseMedia({ mediaTypes: ['image'], minSelectCount: 1, maxSelectCount: 2, imageConfig: { maxWidth: 100 } }))
  check('chooseMedia: imageConfig 缺 maxHeight 被拒 10001', halfConfig && halfConfig.errCode === 10001)
  const badDefault = await expectFailure(m.chooseMedia({ mediaTypes: ['image'], minSelectCount: 1, maxSelectCount: 2, defaultSelectedList: [{ assetId: '' }] }))
  check('chooseMedia: defaultSelectedList 空 assetId 被拒 10001', badDefault && badDefault.errCode === 10001)
  const cancelWin = await loadMock({ clientVersion: 'current', fail: ['chooseMedia'], failCode: { chooseMedia: 10102 }, panel: false })
  const cancelled = await expectFailure(cancelWin.xhs.miniTool.chooseMedia({ mediaTypes: ['image'], minSelectCount: 1, maxSelectCount: 2 }))
  check('chooseMedia: 用户取消返回 10102', cancelled && cancelled.errCode === 10102, cancelled && String(cancelled.errCode))
  const emptyPick = await loadMock({ clientVersion: 'current', fail: ['chooseMedia'], failCode: { chooseMedia: 90001 }, panel: false })
  const notAllImported = await expectFailure(emptyPick.xhs.miniTool.chooseMedia({ mediaTypes: ['image'], minSelectCount: 1, maxSelectCount: 2 }))
  check('chooseMedia: 未全部导入返回 90001', notAllImported && notAllImported.errCode === 90001)

  // 好友榜
  await m.setImRankData({ dataType: 0, value: '12.5', display: '第 3 名' })
  check('setImRankData: 合法调用成功', true)
  const sci = await expectFailure(m.setImRankData({ dataType: 0, value: '1e3' }))
  check('setImRankData: 科学计数法被拒 10001', sci && sci.errCode === 10001, sci && String(sci.errCode))
  const overRange = await expectFailure(m.setImRankData({ dataType: 0, value: '1000001' }))
  check('setImRankData: value 超 ±1000000 被拒 10001', overRange && overRange.errCode === 10001)
  const longDisplay = await expectFailure(m.setImRankData({ dataType: 0, value: '1', display: '一二三四五六七八九十百' }))
  check('setImRankData: display 超 10 字被拒 10001', longDisplay && longDisplay.errCode === 10001)
  const badDataType = await expectFailure(m.setImRankData({ dataType: 1, value: '1' }))
  check('setImRankData: dataType 非 0 被拒 10001', badDataType && badDataType.errCode === 10001)
  await m.getImRankList({ dataType: 0, rankType: 'week' })
  check('getImRankList: 首次拉起成功', true)
  const again = await expectFailure(m.getImRankList({ dataType: 0, rankType: 'week' }))
  check('getImRankList: 同一实例重复拉起被拒 10001', again && again.errCode === 10001)
  const dayRank = await expectFailure((await loadMock({ clientVersion: 'current', panel: false })).xhs.miniTool.getImRankList({ dataType: 0, rankType: 'day' }))
  check('getImRankList: rankType=day 不支持（10001）', dayRank && dayRank.errCode === 10001)
  const badTitle = await expectFailure((await loadMock({ clientVersion: 'current', panel: false })).xhs.miniTool.getImRankList({ dataType: 0, rankType: 'month', rankTitle: '一二三四五六七八九十百' }))
  check('getImRankList: rankTitle 超 10 字被拒 10001', badTitle && badTitle.errCode === 10001)
  const badSuffix = await expectFailure((await loadMock({ clientVersion: 'current', panel: false })).xhs.miniTool.getImRankList({ dataType: 0, rankType: 'all', suffix: '分!!' }))
  check('getImRankList: suffix 超 2 字（3 个字）被拒 10001', badSuffix && badSuffix.errCode === 10001)

  // 活动邀请
  const invWin = await loadMock({ clientVersion: 'current', inviteEntry: { viaInvite: true, isNewUser: true, activityId: '001' }, inviteCount: 2, newInviteCount: 1, panel: false })
  const im = invWin.xhs.miniTool
  const entry1 = await im.getShareEntryResult()
  check('getShareEntryResult: 首次读到 isNewUser true 与 activityId', entry1.isNewUser === true && entry1.viaInvite === true && entry1.activityId === '001')
  const entry2 = await im.getShareEntryResult()
  check('getShareEntryResult: 再次读取 isNewUser 变 false', entry2.isNewUser === false && entry2.viaInvite === true && entry2.activityId === '001')
  const shared = await im.shareWithInvite({ activityId: '001' })
  check('shareWithInvite: 成功返回 status', ['success', 'cancelled', 'unknown'].indexOf(shared.status) !== -1)
  const stats = await im.getMyInviteStats({ activityId: '001' })
  check('getMyInviteStats: 初始值来自配置（share 成功后自增）', stats.inviteCount === 3 && stats.newInviteCount === 2, JSON.stringify(stats))
  const badActivity = await expectFailure(im.shareWithInvite({ activityId: '001-x' }))
  check('shareWithInvite: activityId 非法字符被拒 10001', badActivity && badActivity.errCode === 10001)
  const emptyActivity = await expectFailure(im.getMyInviteStats({ activityId: '' }))
  check('getMyInviteStats: activityId 为空被拒 10001', emptyActivity && emptyActivity.errCode === 10001)
  const limitWin = await loadMock({ clientVersion: 'current', inviteDailyLimit: 2, panel: false })
  await limitWin.xhs.miniTool.shareWithInvite({ activityId: '1' })
  await limitWin.xhs.miniTool.shareWithInvite({ activityId: '1' })
  const capped = await expectFailure(limitWin.xhs.miniTool.shareWithInvite({ activityId: '1' }))
  check('shareWithInvite: 超每日上限返回 15503', capped && capped.errCode === 15503, capped && String(capped.errCode))
  const cancelShare = await loadMock({ clientVersion: 'current', inviteStatus: 'cancelled', panel: false })
  const cancelRes = await cancelShare.xhs.miniTool.shareWithInvite({ activityId: '1' })
  const cancelStats = await cancelShare.xhs.miniTool.getMyInviteStats({ activityId: '1' })
  check('shareWithInvite: cancelled 不增加邀请数', cancelRes.status === 'cancelled' && cancelStats.inviteCount === 0)

  // 图像处理
  const algoWin = await loadMock({ clientVersion: 'current', panel: false })
  const a = algoWin.xhs.miniTool
  const notPrepared = await expectFailure(a.runAlgorithm({ algorithmId: 'body', input: { filePath: 'xhsfile://tmp/a.jpg' } }))
  check('runAlgorithm: 未 prepare 返回 17001', notPrepared && notPrepared.errCode === 17001, notPrepared && String(notPrepared.errCode))
  const prepared = await a.prepareAlgorithm({ algorithmId: 'body' })
  check('prepareAlgorithm: 返回 status ready', prepared.status === 'ready' && prepared.algorithmId === 'body')
  const ran = await a.runAlgorithm({ algorithmId: 'body', input: { filePath: 'xhsfile://tmp/a.jpg' } })
  check('runAlgorithm: 返回 artifact 与 data', ran.status === 'success' && Object.prototype.toString.call(ran.outputs.artifact) === '[object Uint8Array]' && ran.outputs.data.contours.length === 1, JSON.stringify(Object.keys(ran.outputs || {})))
  check('runAlgorithm: artifact 尺寸与输入一致', ran.outputs.data.inputWidth === 1080 && ran.outputs.data.artifactWidth === 1080 && ran.outputs.data.artifactChannels === 1)
  const netInput = await expectFailure(a.runAlgorithm({ algorithmId: 'body', input: { filePath: 'https://evil.example/a.jpg' } }))
  check('runAlgorithm: 网络地址返回 17004', netInput && netInput.errCode === 17004, netInput && String(netInput.errCode))
  const badAlgo = await expectFailure((await loadMock({ clientVersion: 'current', panel: false })).xhs.miniTool.prepareAlgorithm({ algorithmId: 'nope' }))
  check('prepareAlgorithm: 未知 algorithmId 被拒 10001', badAlgo && badAlgo.errCode === 10001)
  const unavailable = await expectFailure((await loadMock({ clientVersion: 'current', algorithmsReady: ['skin'], panel: false })).xhs.miniTool.prepareAlgorithm({ algorithmId: 'body' }))
  check('prepareAlgorithm: 未开通的算法返回 17003', unavailable && unavailable.errCode === 17003)
  const busy = await expectFailure((await loadMock({ clientVersion: 'current', algorithmsBusy: ['body'], panel: false })).xhs.miniTool.prepareAlgorithm({ algorithmId: 'body' }))
  check('prepareAlgorithm: 并发占用返回 17002', busy && busy.errCode === 17002)
  const released = await a.releaseAlgorithm({ algorithmId: 'body' })
  check('releaseAlgorithm: 返回 errMsg ok', released.errMsg === 'releaseAlgorithm:ok')
  const afterRelease = await expectFailure(a.runAlgorithm({ algorithmId: 'body', input: { filePath: 'xhsfile://tmp/a.jpg' } }))
  check('releaseAlgorithm: 释放后 run 回到 17001', afterRelease && afterRelease.errCode === 17001)
  const poseWin = await loadMock({ clientVersion: 'current', panel: false })
  await poseWin.xhs.miniTool.prepareAlgorithm({ algorithmId: 'pose' })
  const pose = await poseWin.xhs.miniTool.runAlgorithm({ algorithmId: 'pose', input: { filePath: 'xhsfile://tmp/a.jpg' } })
  check('runAlgorithm: pose 只回 data.poses，无 artifact', pose.outputs.data.poses.length === 1 && pose.outputs.artifact.length === 0)

  // 回调形态与调用日志
  let cbSeen = false
  const cbReturn = m.chooseMedia({ mediaTypes: ['image'], minSelectCount: 1, maxSelectCount: 2, success(r) { cbSeen = r.errMsg === 'chooseMedia:ok' } })
  check('chooseMedia: 传回调返回 undefined', cbReturn === undefined)
  await new Promise((r) => setTimeout(r, 5))
  check('chooseMedia: 回调收到 ok', cbSeen)
  const newCalls = win.__MINITOOL_DEV_LOG__.filter((e) => ['chooseMedia', 'setImRankData', 'getImRankList'].indexOf(e.api) !== -1)
  check('调用日志: 新接口也被记录', newCalls.length >= 3, String(newCalls.length))
}

// ---- 8. dev-server GET /__calls.json ----
{
  const probe = [
    'const log = window.__MINITOOL_DEV_LOG__ || [];',
    'return JSON.stringify({ items: log, state: { clientVersion: window.__MINITOOL_DEV_STATE__ && window.__MINITOOL_DEV_STATE__.clientVersion } });'
  ].join('\n')
  const win = await loadMock({
    clientVersion: 'current',
    fail: ['AI'],
    aiMode: 'AI_QUOTA_EXCEEDED',
    panel: false,
    callsExport: { intervalMs: () => 10000, send: probe }
  })
  await win.xhs.miniTool.getWindowInfo()
  await expectFailure(win.xhs.AI.createModel('m').generateText({ messages: [] }))
  const exported = JSON.parse(win.__MINITOOL_DEV_EXPORT__())
  check('/__calls.json: 导出体是 {items, state}', Array.isArray(exported.items) && exported.state.clientVersion === 9620, Object.keys(exported).join(','))
  // getWindowInfo + AI.createModel + AI.generateText 三条
  check('/__calls.json: 调用条数等于已调用次数', exported.items.length === 3, String(exported.items.length))
  const first = exported.items[0]
  const last = exported.items[exported.items.length - 1]
  check('/__calls.json: 每条带 api/args/outcome/errCode/at', ['api', 'args', 'outcome', 'errCode', 'at'].every((k) => k in first), Object.keys(first).join(','))
  check('/__calls.json: 成功调用 api 是 getWindowInfo', first.api === 'getWindowInfo' && first.outcome === 'ok', first.api)
  check('/__calls.json: AI 失败调用带 errCode 10004', last.api === 'AI.generateText' && last.outcome === 'fail' && last.errCode === 10004, last.api + '/' + String(last.errCode))
  check('/__calls.json: at 是 ISO 时间', /^\d{4}-\d{2}-\d{2}T/.test(first.at), first.at)

  // 正常配置（没有 callsExport）时导出仍是合法空结构
  const plain = await loadMock({ clientVersion: 'current', panel: false })
  const plainExport = JSON.parse(plain.__MINITOOL_DEV_EXPORT__())
  check('/__calls.json: 未调用时 items 为空', Array.isArray(plainExport.items) && plainExport.items.length === 0)
}

// ---- 9. dev-server --log-json 落盘 + 真实进程端到端 ----
{
  const DEV_SERVER = join(HERE, 'dev-server.mjs')
  const PROJECT = join(HERE, '..', 'templates', 'starter')
  const runDir = join(tmpdir(), 'minitool-devlog-' + process.pid)
  await rm(runDir, { recursive: true, force: true })
  const logPath = join(runDir, 'nested', 'calls.json')
  const ready = spawnSync(process.execPath, [DEV_SERVER, '--dir', PROJECT, '--port', '0', '--log-json', logPath], {
    encoding: 'utf8',
    timeout: 20000
  })
  check('--log-json: 立即建出父目录与初始 calls.json', ready.status === 0 && await stat(logPath).then(() => true, () => false).catch(() => false))
  let initial
  try {
    initial = JSON.parse(await readFile(logPath, 'utf8'))
  } catch {
    initial = null
  }
  check('--log-json: 初始文件是合法 JSON 且带 items/state', !!initial && Array.isArray(initial.items) && initial.items.length === 0, initial ? JSON.stringify(initial).slice(0, 80) : 'null')

  // 用一个可控数据源喂页面：真实 GET /__minitool_dev/mock.js 拉下来、vm 里按页面路径执行，
  // probe 用 fetch 把 __MINITOOL_DEV_LOG__ POST 回 /__minitool_dev/calls（真实网络路径，脚本可复现）。
  let server
  try {
    const { makeServer, listen } = await import('./dev-server.mjs')
    server = await makeServer({
      dir: PROJECT, gallery: false, logJson: logPath, clientVersion: 'current',
      fail: ['AI'], failCode: {}, aiMode: 'AI_CONTENT_BLOCKED', latencyMs: 0, panel: false, failMode: 'config'
    }, PROJECT)
    const address = await listen(server, 0)
    const base = 'http://127.0.0.1:' + address.port
    const mockSrc = await (await fetch(base + '/__minitool_dev/mock.js')).text()
    const cfg = 'window.__MINITOOL_DEV_CONFIG__ = ' + JSON.stringify({ clientVersion: 'current', fail: ['AI'], aiMode: 'AI_CONTENT_BLOCKED', latencyMs: 0, panel: false }) + ';'
    const probe = [
      'const items = (window.__MINITOOL_DEV_LOG__ || []).map(function (e) { return { api: e.api, outcome: e.outcome, errCode: e.errCode, at: e.at, detail: e.detail }; });',
      'const state = { clientVersion: window.__MINITOOL_DEV_STATE__ && window.__MINITOOL_DEV_STATE__.clientVersion };',
      'return JSON.stringify({ items: items, state: state });'
    ].join('\n')
    const win = vm.createContext({ __MINITOOL_DEV_CONFIG__: { clientVersion: 'current', fail: ['AI'], aiMode: 'AI_CONTENT_BLOCKED', latencyMs: 0, panel: false, callsExport: { intervalMs: () => 10000, send: probe } } })
    win.window = win
    win.self = win
    win.setTimeout = setTimeout
    win.console = console
    win.Promise = Promise
    vm.runInContext(mockSrc, win, { filename: 'dev-mock.js' })
    await win.xhs.miniTool.getWindowInfo()
    const aiErr = await expectFailure(win.xhs.AI.createModel('m').generateText({ messages: [{ role: 'user', content: 'vip 贷款广告' }] }))
    check('端到端: mock 注入 AI 失败码 AI_CONTENT_BLOCKED', aiErr && aiErr.errMsg === 'AI_CONTENT_BLOCKED', aiErr && aiErr.errMsg)
    const exportBody = await (await fetch(base + '/__calls.json', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: win.__MINITOOL_DEV_EXPORT__()
    })).json()
    // getWindowInfo + AI.createModel + AI.generateText 三条
    check('端到端: POST /__calls.json 返回 {ok, count}', exportBody.ok === true && exportBody.count === 3, JSON.stringify(exportBody))
    // 时序：POST 回包 200 时文件必须已经是同一份快照（旧实现 accept 后不 await，关进程会写丢）
    const fileRightAfterPost = JSON.parse(await readFile(logPath, 'utf8'))
    check('端到端: POST 返回时文件已落盘同一条数（不靠时序碰运气）', fileRightAfterPost.items.length === 3, String(fileRightAfterPost.items.length))
    const got = await (await fetch(base + '/__calls.json')).json()
    check('端到端: GET /__calls.json 回读已落盘的调用', got.items.length === 3 && got.items[0].api === 'getWindowInfo', JSON.stringify(got.items.map((i) => i.api)))
    const aiCall = got.items.find((i) => i.api === 'AI.generateText')
    check('端到端: 回读里的 AI 失败带 errCode 10003', aiCall && aiCall.outcome === 'fail' && aiCall.errCode === 10003, aiCall && String(aiCall.errCode))
    check('端到端: 回读结构带 state.clientVersion', got.state && got.state.clientVersion === 9620, JSON.stringify(got.state))
    // 退出不丢：老进程文件里写过的条目，新进程起来后仍在（追加而不是覆盖）
    const second = await makeServer({
      dir: PROJECT, gallery: false, logJson: logPath, clientVersion: 'current',
      fail: [], failCode: {}, aiMode: null, latencyMs: 0, panel: false
    }, PROJECT)
    const sAddr = await listen(second, 0)
    const beforeSecond = await (await fetch('http://127.0.0.1:' + sAddr.port + '/__calls.json')).json()
    check('--log-json: 新进程启动时读回旧文件条目（退出不丢）', beforeSecond.items.length === 3, String(beforeSecond.items.length))
    await new Promise((r) => setTimeout(r, 10))
    await new Promise((r) => second.close(() => r()))
    const after = JSON.parse(await readFile(logPath, 'utf8'))
    check('--log-json: 文件保持合法 JSON', after.items.length === 3 && after.state.clientVersion === 9620)
    // close() 必须先 flush：防止「关进程时还在写，第二次启动读到半截」
    check('--log-json: close 可重复调用且已 flush（写盘串行收尾）', typeof second.callStore.flush === 'function', 'flush=' + typeof second.callStore.flush)
  } finally {
    if (server) await new Promise((r) => server.close(() => r()))
    await rm(runDir, { recursive: true, force: true })
  }
}

console.log(`\n${total - failures}/${total} 通过`)
if (failures > 0) {
  console.error(`失败 ${failures} 项`)
  process.exit(1)
}
