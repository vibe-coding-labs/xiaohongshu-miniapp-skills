import { createApp } from 'vue'
import './style.css'
import App from './App.vue'

// 安全区与版本读取在 App.vue 的 mounted 里执行；这里只负责挂载。
createApp(App).mount('#app')
