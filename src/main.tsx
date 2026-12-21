import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { boot } from './game/auth'
import { AuthScreen, BootMessage } from './components/AuthScreen'

const root = createRoot(document.getElementById('root')!)
const show = (node: ReactNode) => root.render(<StrictMode>{node}</StrictMode>)

// Đăng nhập và tải bản lưu xong mới import game: các store đọc bản lưu ngay lúc được tạo,
// và màn hình đăng nhập không phải tải cả cảnh 3D
async function start() {
  show(<BootMessage text="Connecting…" />)
  const result = await boot()
  if (result === 'ok') {
    const { default: App } = await import('./App')
    show(<App />)
  } else if (result === 'signed-out') show(<AuthScreen />)
  else if (result === 'no-config')
    show(<BootMessage text="Supabase is not set up. Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env, then restart npm run dev." />)
  else show(<BootMessage text="Can't reach the server. Check your connection." retry />)
}

void start()
