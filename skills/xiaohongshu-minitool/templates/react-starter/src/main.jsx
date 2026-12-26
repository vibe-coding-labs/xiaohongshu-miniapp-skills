import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'

// 安全区与版本读取在 App 的 useEffect 里执行；这里只负责挂载。
createRoot(document.getElementById('root')).render(React.createElement(App))
