import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import toast from 'react-hot-toast'
import { setupAutoUpdate } from './lib/autoUpdate'

setupAutoUpdate({
  onNotice: () => toast('系統已更新，請完成手邊工作後按 Ctrl + F5 重新整理', { duration: Infinity }),
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
