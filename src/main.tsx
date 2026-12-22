import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { boot } from './game/auth'

const root = createRoot(document.getElementById('root')!)
const show = (node: ReactNode) => root.render(<StrictMode>{node}</StrictMode>)

// Màn hình chờ cực nhẹ — không kéo theo bất kỳ store game nào.
// AuthScreen/LoginScene sẽ import Shop/Market/... → tạo store → phải đợi sau boot().
show(
  <div className="auth-screen" style={{ background: '#1a1215' }}>
    <div className="auth-card">
      <h1>🌻 Harvest Haven</h1>
      <p className="auth-message">Connecting…</p>
    </div>
  </div>,
)

async function start() {
  const result = await boot()

  if (result === 'ok') {
    // loadSave() đã điền cache từ DB → import App bây giờ thì store đọc đúng dữ liệu
    const { default: App } = await import('./App')
    show(<App />)
    return
  }

  // AuthScreen import ở đây: store chưa được tạo khi trang load,
  // nên khi người dùng đăng nhập xong rồi location.reload() thì boot() → loadSave() → cache đầy → store đúng
  const { AuthScreen, BootMessage } = await import('./components/AuthScreen')
  if (result === 'signed-out') show(<AuthScreen />)
  else if (result === 'no-config')
    show(<BootMessage text="Supabase is not set up. Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env, then restart npm run dev." />)
  else show(<BootMessage text="Can't reach the server. Check your connection." retry />)
}

void start()
