import { beforeEach, expect, it, vi } from 'vitest'

const account = vi.hoisted(() => ({ currentUser: null as string | null }))
vi.mock('../../shared/account/auth', () => account)

// server giả: một dòng saves, ghi đè cả dòng như upsert thật
const server = vi.hoisted(() => ({ data: {} as Record<string, unknown> }))
vi.mock('../../shared/account/supabase', () => ({
  SAVES_TABLE: 'saves',
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { data: server.data, updated_at: '' }, error: null }) }) }),
      upsert: async (row: { data: Record<string, unknown> }) => {
        server.data = structuredClone(row.data)
        return { error: null }
      },
    }),
  },
}))

import { CLASS_ORDER } from '../data/classes'

/** Tải lại trang: mọi module (cache, store) dựng lại từ đầu, chỉ còn dữ liệu trên server */
async function reload(user: string) {
  vi.resetModules()
  account.currentUser = user
  const cloud = await import('../../shared/account/cloudSave')
  await cloud.loadSave(`id-${user}`, user)
  await import('../systems/rpgStore')
  return { cloud, slots: await import('../systems/saveSlots') }
}

beforeEach(() => {
  const local = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => local.set(k, v) })
  vi.stubGlobal('document', { addEventListener: () => {} })
  vi.stubGlobal('window', { addEventListener: () => {} })
  server.data = { 'farm-save-v4': { state: { coins: 5 } } }
})

it('turtle can keep a character of every class; all survive reloads and later saves', async () => {
  let { cloud, slots } = await reload('turtle')
  for (const id of CLASS_ORDER) {
    const i = slots.firstEmptySlot()
    expect(i).toBeGreaterThanOrEqual(0)
    slots.createInSlot(i, id, `Hero ${id}`)
    await new Promise((r) => setTimeout(r)) // chờ lần gửi của createInSlot xong
  }
  await cloud.flushSave()
  // tải lại, chơi tiếp nhân vật thứ 7 rồi lưu: các nhân vật khác vẫn còn
  ;({ cloud, slots } = await reload('turtle'))
  expect(slots.slot.active).toBe(6)
  await slots.openSlot(6)
  const { useRpg } = await import('../systems/rpgStore')
  expect(useRpg.getState().game.classId).toBe(CLASS_ORDER[6])
  useRpg.getState().setGame({ ...useRpg.getState().game, gold: 777 })
  await cloud.flushSave()
  ;({ slots } = await reload('turtle'))
  expect(slots.slotSummaries().flatMap((s) => (s ? [s.classId] : []))).toEqual(CLASS_ORDER)
  expect(slots.firstEmptySlot()).toBe(7)
  expect(server.data['farm-save-v4']).toEqual({ state: { coins: 5 } })
})

it('other accounts still have 3 slots', async () => {
  const { slots } = await reload('rabbit')
  expect(slots.slotSummaries()).toHaveLength(3)
  for (let i = 0; i < 3; i++) slots.createInSlot(i, 'mage', 'Hero')
  expect(slots.firstEmptySlot()).toBe(-1)
})
