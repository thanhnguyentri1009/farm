import { EMAIL_DOMAIN, supabase } from './supabase'
import { flushSave, loadSave } from './cloudSave'

// Đăng nhập qua Supabase Auth bằng tên người dùng: Supabase cần email nên ghép "tên@EMAIL_DOMAIN".
// Đổi tài khoản thì tải lại trang để mọi store nạp lại từ đầu, không lẫn dữ liệu giữa hai người.

export const NAME_RULE = /^[a-z0-9_]{3,20}$/
/** Supabase mặc định yêu cầu tối thiểu 6 ký tự */
export const MIN_PASSWORD = 6

/** Tên tài khoản đang chơi: gán trong boot(), trước khi tải game */
export let currentUser: string | null = null

export type BootResult = 'ok' | 'signed-out' | 'no-config' | 'offline'

export const normalizeName = (name: string) => name.trim().toLowerCase()
const toEmail = (name: string) => `${name}@${EMAIL_DOMAIN}`

/** Khởi động: kiểm tra phiên đăng nhập và tải bản lưu từ server */
export async function boot(): Promise<BootResult> {
  if (!supabase) return 'no-config'
  const { data } = await supabase.auth.getSession()
  const user = data.session?.user
  if (!user) return 'signed-out'
  const meta = user.user_metadata as { username?: string }
  const name = meta.username ?? user.email?.split('@')[0] ?? 'farmer'
  try {
    await loadSave(user.id, name)
  } catch {
    return 'offline'
  }
  currentUser = name
  return 'ok'
}

/** Thông báo lỗi của Supabase → câu dễ hiểu cho người chơi */
function friendly(message: string): string {
  if (/already registered/i.test(message)) return 'That username is taken'
  if (/invalid login credentials/i.test(message)) return 'Wrong username or password'
  if (/email not confirmed/i.test(message)) return 'Email confirmation is on: turn off "Confirm email" in Supabase'
  if (/email address .* is invalid/i.test(message)) return 'Supabase rejected the login email: set VITE_SUPABASE_EMAIL_DOMAIN in .env'
  if (/fetch|network/i.test(message)) return "Can't reach the server. Check your connection."
  return message
}

/** Đăng ký: trả về lỗi để hiện lên form, hoặc null nếu thành công (trang sẽ tải lại) */
export async function register(rawName: string, password: string): Promise<string | null> {
  if (!supabase) return 'Supabase is not configured'
  const name = normalizeName(rawName)
  if (!NAME_RULE.test(name)) return 'Username: 3–20 letters, numbers or _'
  if (password.length < MIN_PASSWORD) return `Password needs at least ${MIN_PASSWORD} characters`
  const { data, error } = await supabase.auth.signUp({
    email: toEmail(name),
    password,
    options: { data: { username: name } },
  })
  if (error) return friendly(error.message)
  // bật "Confirm email" thì Supabase không trả phiên đăng nhập (và không gửi được thư tới email giả)
  if (!data.session) return 'Email confirmation is on: turn off "Confirm email" in Supabase'
  location.reload()
  return null
}

export async function login(rawName: string, password: string): Promise<string | null> {
  if (!supabase) return 'Supabase is not configured'
  const name = normalizeName(rawName)
  if (!NAME_RULE.test(name)) return 'Wrong username or password'
  const { error } = await supabase.auth.signInWithPassword({ email: toEmail(name), password })
  if (error) return friendly(error.message)
  location.reload()
  return null
}

export async function logout() {
  await flushSave()
  await supabase?.auth.signOut()
  location.reload()
}
