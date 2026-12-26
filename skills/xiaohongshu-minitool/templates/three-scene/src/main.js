// Three.js r160 起步：旋转立方体 + 少量实例化方块，全部程序化几何，零外部贴图。
//
// 容器约束（必须遵守）：
//   - Chrome 61 只有 WebGL1 → 必须用 r160 及更早（r163 起 WebGLRenderer 强制 WebGL2）。
//   - 外部贴图不可用 → 只用 BoxGeometry 等程序化几何 + 纯色 MeshBasicMaterial/Lambert。
//   - 禁止 fetch → 不要 import TextureLoader / FileLoader / GLTFLoader（会带进 fetch 代码）。
//   - WebGL 上下文丢失要提示；渲染循环要能暂停（切后台省电）。
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  Mesh,
  BoxGeometry,
  MeshLambertMaterial,
  MeshBasicMaterial,
  DirectionalLight,
  AmbientLight,
  Color
} from 'three'
import { applySafeArea } from './platform.js'
import './style.css'

const CUBES = 12

function status(text) {
  const el = document.getElementById('status')
  if (el) el.textContent = text
}

function boot() {
  applySafeArea().catch(function () {})

  const host = document.getElementById('app')
  const width = Math.min(window.innerWidth || 375, 480)
  const height = Math.min(window.innerHeight || 640, 720)

  let renderer
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: false })
  } catch (error) {
    status('WebGL 不可用：' + ((error && error.message) || '初始化失败') + '。请改用 canvas-poster 或 webgl-lite 模板。')
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(width, height)
  renderer.setClearColor(new Color(0x101322))
  host.appendChild(renderer.domElement)

  const scene = new Scene()
  const camera = new PerspectiveCamera(50, width / height, 0.1, 100)
  camera.position.set(0, 0.6, 4.2)
  camera.lookAt(0, 0, 0)

  scene.add(new AmbientLight(0xffffff, 0.7))
  const light = new DirectionalLight(0xffffff, 1.1)
  light.position.set(2, 3, 4)
  scene.add(light)

  const core = new Mesh(new BoxGeometry(1.15, 1.15, 1.15), new MeshLambertMaterial({ color: 0xff2442 }))
  scene.add(core)

  const satellites = []
  const palette = [0xff7a00, 0xffd400, 0x2bd97c, 0x37a2ff, 0xb45cff, 0xff5c8a]
  for (let i = 0; i < CUBES; i += 1) {
    const mesh = new Mesh(new BoxGeometry(0.22, 0.22, 0.22), new MeshBasicMaterial({ color: palette[i % palette.length] }))
    const angle = (i / CUBES) * Math.PI * 2
    mesh.userData = { angle: angle, radius: 1.9, speed: 0.25 + (i % 3) * 0.08, tilt: (i % 5) * 0.12 }
    scene.add(mesh)
    satellites.push(mesh)
  }

  let elapsed = 0
  let raf = null
  let running = true

  function frame() {
    if (!running) return
    elapsed += 1 / 60
    core.rotation.x = elapsed * 0.5
    core.rotation.y = elapsed * 0.8
    for (const mesh of satellites) {
      const d = mesh.userData
      const a = d.angle + elapsed * d.speed
      mesh.position.set(Math.cos(a) * d.radius, Math.sin(a * 0.7) * d.tilt, Math.sin(a) * d.radius)
      mesh.rotation.x = a
      mesh.rotation.y = a * 1.3
    }
    renderer.render(scene, camera)
    raf = window.requestAnimationFrame(frame)
  }
  raf = window.requestAnimationFrame(frame)

  renderer.domElement.addEventListener('webglcontextlost', function (event) {
    event.preventDefault()
    running = false
    if (raf !== null) window.cancelAnimationFrame(raf)
    status('WebGL 上下文丢失，已暂停渲染；请回到前台重开。')
  })

  const version = renderer.capabilities && renderer.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL1'
  status('Three.js r160 已启动 · ' + version + ' · ' + (CUBES + 1) + ' 个程序化几何，无外部贴图。')
}

boot()
