import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { boot } from './shared/account/auth'

const FARM = new URLSearchParams(location.search).has('farm')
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
  // trang thử nhân vật: chỉ bản dev, không cần đăng nhập
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('dev') === 'characters') {
    await import('./rpg/ui/rpg.css')
    const { default: CharacterLab } = await import('./rpg/dev/CharacterLab')
    show(<CharacterLab />)
    return
  }
  const result = await boot()

  if (result === 'ok') {
    // loadSave() đã điền cache từ DB → import App bây giờ thì store đọc đúng dữ liệu
    // Nông trại tạm tắt: mặc định vào chế độ RPG, thêm ?farm vào URL để chơi nông trại như cũ
    if (FARM) {
      const { default: App } = await import('./farm/FarmApp')
      show(<App />)
    } else {
      const { default: RpgApp } = await import('./rpg/RpgApp')
      show(<RpgApp />)
    }
    return
  }

  // AuthScreen import ở đây: store chưa được tạo khi trang load,
  // nên khi người dùng đăng nhập xong rồi location.reload() thì boot() → loadSave() → cache đầy → store đúng
  const { AuthScreen, BootMessage } = await import('./shared/account/AuthScreen')
  if (result === 'signed-out') show(<AuthScreen />)
  else if (result === 'no-config')
    show(<BootMessage text="Supabase is not set up. Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env, then restart npm run dev." />)
  else show(<BootMessage text="Can't reach the server. Check your connection." retry />)
}

void start()
