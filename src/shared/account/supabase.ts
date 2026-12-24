import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const URL = import.meta.env.VITE_SUPABASE_URL ?? ''
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

/** .env còn giá trị mẫu hoặc thiếu: báo ra màn hình thay vì lỗi khó hiểu */
export const SUPABASE_READY = /^https:\/\/.+/.test(URL) && !URL.includes('your-project-ref') && KEY.length > 20

export const EMAIL_DOMAIN = import.meta.env.VITE_SUPABASE_EMAIL_DOMAIN || 'players.sunnyfarm.local'

/** Một bản lưu trên server: data = { 'farm-save-v4': {...}, 'farm-buildings-v1': {...} } */
export type SaveRow = { user_id: string; username: string; data: Record<string, unknown>; updated_at: string }

export const SAVES_TABLE = 'saves'

export const supabase: SupabaseClient | null = SUPABASE_READY ? createClient(URL, KEY) : null
