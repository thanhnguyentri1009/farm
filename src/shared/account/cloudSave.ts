import type { StateStorage } from 'zustand/middleware'
import { SAVES_TABLE, supabase, type SaveRow } from './supabase'

// Bản lưu trên Supabase: tải một lần khi vào game, các store đọc/ghi vào bộ nhớ (cache),
// thay đổi được gom lại rồi mới đẩy lên server để không gọi mạng mỗi lần set().
// Luôn giữ một bản sao trong localStorage: mất mạng vẫn chơi tiếp, lần sau vào sẽ đẩy lên.

/** Key có thể còn trong bản lưu cũ trước khi có tài khoản (farm: farmStore, placement, guildQuestStore; rpg: saveSlots.ts) */
const SAVE_KEYS = ['farm-save-v4', 'farm-buildings-v1', 'farm-guild-v1', 'rpg-save-v1', 'rpg-save-2', 'rpg-save-3']
/** Gom thay đổi trong khoảng này rồi mới gửi một lần */
const FLUSH_DELAY = 10_000
const RETRY_DELAY = 30_000
const BACKUP_PREFIX = 'farm-cloud-v1@'
/** Bản lưu cũ (trước khi có tài khoản) đã được chuyển lên tài khoản nào thì không chuyển lần nữa */
const LEGACY_CLAIMED = 'farm-legacy-claimed-v1'

type Backup = { data: Record<string, string>; savedAt: number; synced: boolean }

let userId: string | null = null
let username = ''
const cache: Record<string, string> = {}
let dirty = false
let flushing = false
let timer: ReturnType<typeof setTimeout> | undefined

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeBackup(synced: boolean) {
  if (!userId) return
  const b: Backup = { data: cache, savedAt: Date.now(), synced }
  localStorage.setItem(BACKUP_PREFIX + userId, JSON.stringify(b))
}

function fillFromRow(data: Record<string, unknown>) {
  // nạp mọi key: lần gửi sau ghi đè cả dòng, key nào bỏ sót ở đây sẽ mất trên server
  for (const [key, value] of Object.entries(data)) cache[key] = JSON.stringify(value)
}

/** Bản lưu cũ trong trình duyệt: ưu tiên tài khoản cục bộ trùng tên, sau đó là bản lưu không tên */
function claimLegacy(name: string): Record<string, string> | null {
  const claimed = new Set(readJson<string[]>(LEGACY_CLAIMED) ?? [])
  for (const suffix of [`@${name}`, '']) {
    if (claimed.has(suffix)) continue
    const found: Record<string, string> = {}
    for (const key of SAVE_KEYS) {
      const v = localStorage.getItem(key + suffix)
      if (v !== null) found[key] = v
    }
    if (Object.keys(found).length === 0) continue
    claimed.add(suffix)
    localStorage.setItem(LEGACY_CLAIMED, JSON.stringify([...claimed]))
    return found
  }
  return null
}

/** Còn bản lưu cũ chưa thuộc tài khoản nào: báo trên màn hình đăng ký */
export function hasLegacySave(): boolean {
  const claimed = readJson<string[]>(LEGACY_CLAIMED) ?? []
  return !claimed.includes('') && SAVE_KEYS.some((k) => localStorage.getItem(k) !== null)
}

function schedule(delay = FLUSH_DELAY) {
  if (timer === undefined) timer = setTimeout(() => void flushSave(), delay)
}

/** Đẩy bản lưu lên server ngay (nếu có thay đổi) */
export async function flushSave(): Promise<void> {
  clearTimeout(timer)
  timer = undefined
  if (!dirty || flushing || !userId || !supabase) return
  flushing = true
  dirty = false
  const data: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(cache)) data[k] = JSON.parse(v)
  const row: SaveRow = { user_id: userId, username, data, updated_at: new Date().toISOString() }
  const { error } = await supabase.from(SAVES_TABLE).upsert(row)
  flushing = false
  if (error) {
    dirty = true
    schedule(RETRY_DELAY)
  } else if (dirty) schedule()
  else writeBackup(true)
}

/** Tải bản lưu của tài khoản trước khi tạo các store. Lỗi mạng mà không có bản sao → ném lỗi */
export async function loadSave(id: string, name: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured')
  userId = id
  username = name
  const backup = readJson<Backup>(BACKUP_PREFIX + id)
  const { data: row, error } = await supabase
    .from(SAVES_TABLE)
    .select('data, updated_at')
    .eq('user_id', id)
    .maybeSingle<Pick<SaveRow, 'data' | 'updated_at'>>()

  if (error) {
    if (!backup) throw error
    // không gọi được server: chơi tiếp bằng bản sao trong máy
    Object.assign(cache, backup.data)
    dirty = !backup.synced
  } else if (row && Object.keys(row.data).length > 0) {
    // DB luôn là nguồn sự thật khi kết nối được — đảm bảo sync đúng qua nhiều thiết bị
    fillFromRow(row.data)
    writeBackup(true)
  } else {
    // DB chưa có row: lấy bản legacy (trình duyệt cũ) hoặc backup local nếu có
    const legacy = claimLegacy(name)
    if (legacy) Object.assign(cache, legacy)
    else if (backup) Object.assign(cache, backup.data)
    dirty = true // tạo dòng mới trên server
  }
  if (dirty) schedule(1000)

  // rời tab / tắt màn hình điện thoại / có mạng lại: gửi luôn phần còn đợi
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushSave()
  })
  window.addEventListener('pagehide', () => void flushSave())
  window.addEventListener('online', () => void flushSave())
}

/** Storage cho zustand persist: đọc/ghi cache, chỉ đánh dấu cần gửi khi nội dung thật sự đổi */
export const cloudStorage: StateStorage = {
  getItem: (key) => cache[key] ?? null,
  setItem: (key, value) => {
    if (!userId || cache[key] === value) return
    cache[key] = value
    dirty = true
    writeBackup(false)
    schedule()
  },
  removeItem: (key) => {
    if (!(key in cache)) return
    delete cache[key]
    dirty = true
    schedule()
  },
}
