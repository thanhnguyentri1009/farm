import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { cloudStorage } from '../../shared/account/cloudSave'
import { QUESTS, questOf, questXp, type QuestId, type QuestStatus } from '../data/guildQuests'
import { useFarm } from './farmStore'

/*
 * Trạng thái nhiệm vụ của hội (lưu riêng key 'farm-guild-v1', cùng bản save đám mây).
 * Bảng nhiệm vụ chỉ để chọn; nhận / trả nhiệm vụ phải qua quầy tiếp tân.
 */

type QuestStore = {
  status: Record<QuestId, QuestStatus>
  /** Nhiệm vụ đã chọn trên bảng, chờ xác nhận ở quầy */
  picked: QuestId | null
  pick: (id: QuestId) => void
  accept: () => void
  /** Mô phỏng đã làm xong nhiệm vụ đang nhận */
  completeDemo: () => void
  turnIn: () => void
}

const fresh = () => Object.fromEntries(QUESTS.map((q) => [q.id, 'available'])) as Record<QuestId, QuestStatus>

/** Nhiệm vụ đang nhận (accepted hoặc completed chưa lãnh thưởng) */
export const activeQuest = (s: Pick<QuestStore, 'status'>): QuestId | null =>
  QUESTS.find((q) => s.status[q.id] === 'accepted' || s.status[q.id] === 'completed')?.id ?? null

const notify = (text: string) => useFarm.getState().notify(text)

export const useQuests = create<QuestStore>()(
  persist(
    (set, get) => ({
      status: fresh(),
      picked: null,

      pick: (id) => {
        const s = get()
        if (s.status[id] !== 'available') return
        if (activeQuest(s)) return notify('Finish your current quest first')
        set({ picked: id })
        notify(`Picked "${questOf(id).title}" — take it to the reception desk`)
      },

      accept: () => {
        const s = get()
        const id = s.picked
        if (!id || s.status[id] !== 'available') return
        if (activeQuest(s)) return notify('You can only take one quest at a time')
        set({ status: { ...s.status, [id]: 'accepted' }, picked: null })
        notify(`📜 Quest accepted: ${questOf(id).title}`)
      },

      completeDemo: () => {
        const s = get()
        const id = activeQuest(s)
        if (!id || s.status[id] !== 'accepted') return
        set({ status: { ...s.status, [id]: 'completed' } })
        notify(`✅ ${questOf(id).title} done — report to the reception desk`)
      },

      turnIn: () => {
        const s = get()
        const id = activeQuest(s)
        // chỉ completed mới lãnh được; đổi trạng thái trước khi cộng tiền để không lãnh hai lần
        if (!id || s.status[id] !== 'completed') return
        set({ status: { ...s.status, [id]: 'rewarded' } })
        const q = questOf(id)
        const farm = useFarm.getState()
        useFarm.setState({ coins: farm.coins + q.rewardGold })
        farm.gainXp(questXp(q))
        notify(`🏅 Reward: +${q.rewardGold.toLocaleString()} coins · +${questXp(q)} XP`)
      },
    }),
    {
      name: 'farm-guild-v1',
      storage: createJSONStorage(() => cloudStorage),
      version: 1,
      partialize: (s) => ({ status: s.status, picked: s.picked }),
      // nhiệm vụ mới thêm sau này: bản lưu cũ chưa có thì coi là available
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<QuestStore>
        return { ...current, ...s, status: { ...fresh(), ...s.status } }
      },
    },
  ),
)
