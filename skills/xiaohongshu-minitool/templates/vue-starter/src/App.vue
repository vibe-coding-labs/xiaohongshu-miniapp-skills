<template>
  <div class="app">
    <header class="app-header">
      <h1>{{ title }}</h1>
      <p class="subtitle">{{ subtitle }}</p>
    </header>

    <main class="app-main">
      <section class="card">
        <h2>客户端</h2>
        <p class="value">{{ clientText }}</p>
        <p class="hint">{{ clientHint }}</p>
      </section>

      <section class="card">
        <h2>示例交互</h2>
        <div class="counter">
          <button type="button" class="btn ghost" @click="decrement">减一</button>
          <span class="count">{{ count }}</span>
          <button type="button" class="btn" @click="increment">加一</button>
        </div>
        <button type="button" class="btn block" :disabled="saving" @click="saveToAlbum">
          {{ saving ? '正在保存…' : '把计数画成图片保存到相册' }}
        </button>
      </section>

      <p class="status" role="status">{{ status }}</p>
    </main>
  </div>
</template>

<script>
import { getClientVersion, applySafeArea, getMiniToolForClient } from './platform.js'

export default {
  name: 'App',
  data() {
    return {
      title: 'Vue 小工具',
      subtitle: 'Vue 3 + Vite 6 起步模板（ES2017 / Chrome 61 IIFE）',
      count: 0,
      saving: false,
      status: '',
      clientText: '正在读取…',
      clientHint: ''
    }
  },
  mounted() {
    applySafeArea().catch(function () {})
    this.readVersion()
  },
  methods: {
    increment() {
      this.count += 1
    },
    decrement() {
      this.count -= 1
    },
    readVersion() {
      const self = this
      window.XhsPlatform.getBuildVersion().then(function (buildVersion) {
        const version = getClientVersion(buildVersion)
        if (version === null) {
          self.clientText = '版本未知'
          self.clientHint = '平台能力按不可用处理，所有持久化与相册能力都会走降级提示。'
          return
        }
        self.clientText = '9.' + String(version).slice(1)
        self.clientHint = version >= 9420
          ? '相册保存可用（需 9.42+）。'
          : '低于 9.42：相册保存不可用，将提示升级。'
      })
    },
    saveToAlbum() {
      const self = this
      self.saving = true
      self.status = ''
      getMiniToolForClient(9420, ['saveImageToPhotosAlbum']).then(function (miniTool) {
        if (!miniTool) {
          self.saving = false
          self.status = '当前客户端不支持保存到相册（需 9.42+），请升级小红书后重试。'
          return
        }
        const canvas = document.createElement('canvas')
        canvas.width = 600
        canvas.height = 600
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, 600, 600)
        ctx.fillStyle = '#ff2442'
        ctx.font = 'bold 120px sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(self.count), 300, 300)
        const dataUrl = canvas.toDataURL('image/png')
        return miniTool.saveImageToPhotosAlbum({ filePath: dataUrl }).then(function () {
          self.saving = false
          self.status = '已保存到相册。'
        }, function (err) {
          self.saving = false
          self.status = '保存失败：' + ((err && err.errMsg) || '未知错误')
        })
      })
    }
  }
}
</script>

<style>
:root { --safe-top: 0px; --safe-bottom: 0px; }
html, body { margin: 0; height: 100%; }
body {
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  color: #1f1f22;
  background: #f7f7fa;
}
.app { display: flex; flex-direction: column; min-height: 100vh; }
.app-header { padding: calc(20px + var(--safe-top)) 20px 12px; }
.app-header h1 { margin: 0; font-size: 20px; }
.subtitle { margin: 6px 0 0; font-size: 13px; color: #8a8a95; }
.app-main { flex: 1; padding: 8px 20px calc(20px + var(--safe-bottom)); display: grid; gap: 12px; align-content: start; }
.card { background: #fff; border-radius: 14px; padding: 16px; box-shadow: 0 1px 2px rgba(0, 0, 0, .04); }
.card h2 { margin: 0 0 8px; font-size: 15px; }
.value { margin: 0; font-size: 22px; font-weight: 600; }
.hint { margin: 6px 0 0; font-size: 12px; color: #8a8a95; }
.counter { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.count { font-size: 28px; font-weight: 600; font-variant-numeric: tabular-nums; }
.btn { min-height: 44px; padding: 0 18px; border: 0; border-radius: 12px; background: #ff2442; color: #fff; font-size: 15px; }
.btn.ghost { background: #f1f1f5; color: #1f1f22; }
.btn.block { width: 100%; }
.btn:disabled { opacity: .6; }
.status { margin: 0; font-size: 13px; color: #8a8a95; }
</style>
