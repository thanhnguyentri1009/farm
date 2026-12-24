import { useState, type FormEvent } from 'react'
import { MIN_PASSWORD, login, register } from './auth'
import { hasLegacySave } from './cloudSave'
import { LoginScene } from '../../farm/scene/LoginScene'

type Mode = 'login' | 'register'

/** Màn hình đăng nhập / đăng ký: hiện thay cho game khi chưa đăng nhập */
export function AuthScreen() {
  const [legacy] = useState(hasLegacySave)
  const [mode, setMode] = useState<Mode>(legacy ? 'register' : 'login')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const switchMode = (m: Mode) => {
    setMode(m)
    setError(null)
    setPassword('')
    setConfirm('')
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (mode === 'register' && password !== confirm) return setError('Passwords do not match')
    setBusy(true)
    setError(null)
    const run = mode === 'login' ? login : register
    // thành công thì trang tải lại; chỉ khi lỗi mới cần mở lại form
    void run(name, password).then(
      (err) => {
        if (!err) return
        setError(err)
        setBusy(false)
      },
      () => {
        setError("Can't reach the server. Check your connection.")
        setBusy(false)
      },
    )
  }

  return (
    <div className="auth-screen">
      <LoginScene />
      <form className="auth-card" onSubmit={submit}>
        <h1>🌻 Harvest Haven</h1>
        <div className="auth-tabs" role="tablist">
          <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => switchMode('login')}>
            Log in
          </button>
          <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => switchMode('register')}>
            Sign up
          </button>
        </div>

        <label>
          Username
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={20}
            autoFocus
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            minLength={mode === 'register' ? MIN_PASSWORD : undefined}
            required
          />
        </label>
        {mode === 'register' && (
          <label>
            Confirm password
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              required
            />
          </label>
        )}

        {error && <p className="auth-error">{error}</p>}
        {mode === 'register' && legacy && (
          <p className="auth-note">The farm saved in this browser will move into the first account you create.</p>
        )}

        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? '…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
        <p className="auth-note">Your farm is saved online: log in on any device to keep playing.</p>
      </form>
    </div>
  )
}

/** Màn hình chờ / báo lỗi khi khởi động (đang kết nối, thiếu cấu hình, mất mạng) */
export function BootMessage({ text, retry = false }: { text: string; retry?: boolean }) {
  return (
    <div className="auth-screen">
      <LoginScene />
      <div className="auth-card">
        <h1>🌻 Harvest Haven</h1>
        <p className="auth-message">{text}</p>
        {retry && (
          <button className="auth-submit" onClick={() => location.reload()}>
            Try again
          </button>
        )}
      </div>
    </div>
  )
}
