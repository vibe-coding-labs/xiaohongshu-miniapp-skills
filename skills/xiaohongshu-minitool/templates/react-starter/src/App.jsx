import { useEffect, useState } from 'react'
import { getClientVersion, applySafeArea, getMiniToolForClient } from './platform.js'
import './style.css'

export default function App() {
  const [count, setCount] = useState(0)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [clientText, setClientText] = useState('正在读取…')
  const [clientHint, setClientHint] = useState('')

  useEffect(() => {
    applySafeArea().catch(function () {})
    window.XhsPlatform.getBuildVersion().then(function (buildVersion) {
      const version = getClientVersion(buildVersion)
      if (version === null) {
        setClientText('版本未知')
        setClientHint('平台能力按不可用处理，持久化与相册能力都会走降级提示。')
        return
      }
      setClientText('9.' + String(version).slice(1))
      setClientHint(version >= 9420
        ? '相册保存可用（需 9.42+）。'
        : '低于 9.42：相册保存不可用，将提示升级。')
    })
  }, [])

  function saveToAlbum() {
    setSaving(true)
    setStatus('')
    getMiniToolForClient(9420, ['saveImageToPhotosAlbum']).then(function (miniTool) {
      if (!miniTool) {
        setSaving(false)
        setStatus('当前客户端不支持保存到相册（需 9.42+），请升级小红书后重试。')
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
      ctx.fillText(String(count), 300, 300)
      return miniTool.saveImageToPhotosAlbum({ filePath: canvas.toDataURL('image/png') }).then(function () {
        setSaving(false)
        setStatus('已保存到相册。')
      }, function (err) {
        setSaving(false)
        setStatus('保存失败：' + ((err && err.errMsg) || '未知错误'))
      })
    })
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>React 小工具</h1>
        <p className="subtitle">React 18 + Vite 6 起步模板（ES2017 / Chrome 61 IIFE）</p>
      </header>

      <main className="app-main">
        <section className="card">
          <h2>客户端</h2>
          <p className="value">{clientText}</p>
          <p className="hint">{clientHint}</p>
        </section>

        <section className="card">
          <h2>示例交互</h2>
          <div className="counter">
            <button type="button" className="btn ghost" onClick={() => setCount(count - 1)}>减一</button>
            <span className="count">{count}</span>
            <button type="button" className="btn" onClick={() => setCount(count + 1)}>加一</button>
          </div>
          <button type="button" className="btn block" disabled={saving} onClick={saveToAlbum}>
            {saving ? '正在保存…' : '把计数画成图片保存到相册'}
          </button>
        </section>

        <p className="status" role="status">{status}</p>
      </main>
    </div>
  )
}
