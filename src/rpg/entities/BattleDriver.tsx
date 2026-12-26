import { useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { MONSTERS } from '../data/monsters'
import { itemDef } from '../data/items'
import { NPCS } from '../data/town'
import { lootSeed, onDeath, onKill, pickUp, rollLoot } from '../systems/combat'
import { endlessVitals } from '../systems/perks'
import { useRpg } from '../systems/rpgStore'
import { clone } from '../systems/state'
import { travelTo } from '../world/travel'
import { sfx } from '../core/audio'
import { addNum, addPickup, battle, resetBattle, run, type Mob } from './battle'
import { guardFactor, resetPlayerCombat } from './playerCombat'
import { absorbShield } from './guard'
import { resetRelicGuard, stepRelicRegen, wardFactor } from './relicGuard'
import { player } from './playerState'
import { playerFx } from './playerFx'
import { CLASSES } from '../data/classes'

/*
 * Nối trận đánh với trạng thái game: hạ quái → XP + đồ rơi; trúng đòn → mất máu; gục → về nhà trọ.
 * Đồ rơi tự nhặt trong bán kính 2 m.
 */

const PICK_RADIUS = 2
const CALM = new Set(['idle', 'patrol', 'dead', 'return'])
const hunting = (m: Mob) => !CALM.has(m.state)

const innSpawn = () => {
  const k = NPCS.find((n) => n.service === 'inn')!
  return { x: k.talk.x, z: k.talk.z, facing: 0 }
}

let dead = false

function knockOut() {
  if (dead) return
  if (battle.onDown?.()) return
  dead = true
  playerFx.dead = true
  const st = useRpg.getState()
  const g = clone(st.game)
  const r = onDeath(g, run.loot)
  run.loot = null
  st.setGame(g, true)
  const lost = Object.entries(r.lost).filter(([, n]) => n > 0).map(([id, n]) => `${n} ${itemDef(id).name}`)
  st.openDialogue('Innkeeper', [
    'You were found unconscious and carried back to the inn.',
    `You lost ${r.goldLost} gold${lost.length ? ` and ${lost.join(', ')}` : ''}. Rest up and try again — maybe with more potions.`,
  ])
  sfx('fail')
  travelTo('town', innSpawn(), 'Knocked out…')
}

export function BattleDriver({ zone, inDungeon, seed }: { zone: number; inDungeon: boolean; seed: number }) {
  useEffect(() => {
    resetBattle(zone, inDungeon, seed)
    resetRelicGuard()
    resetPlayerCombat()
    dead = false
    battle.onKill = (m) => {
      if (battle.reward?.(m)) return
      const st = useRpg.getState()
      const g = clone(st.game)
      const lv = onKill(g, m.id, m.elite, zone === 5 && inDungeon)
      st.setGame(g, MONSTERS[m.id].boss || lv > 0)
      addNum(m.x, 1.8, m.z, `+${Math.round(MONSTERS[m.id].xp * (m.elite ? 3 : 1))} XP`, '#b6ff8a')
      if (lv > 0) {
        st.notify(`Level up! You are now level ${g.level}. +${lv * 3} stat points (P)`)
        sfx('level')
        playerFx.cheer++
      }
      if (!m.minion) for (const d of rollLoot(m.id, m.elite, lootSeed(g, m.uid), inDungeon, CLASSES[g.classId].weaponType)) addPickup(m.x, m.z, d)
      sfx('hit')
    }
    battle.onHurt = (amount) => {
      const st = useRpg.getState()
      if (dead) return
      if (endlessVitals()) return sfx('hurt')
      // lá chắn hấp thụ trước, phần còn lại trừ HP
      const rest = absorbShield(Math.max(1, Math.round(amount * guardFactor() * wardFactor())))
      if (rest <= 0) return sfx('hit')
      const g = clone(st.game)
      g.hp = Math.max(0, g.hp - rest)
      st.setGame(g)
      sfx('hurt')
      if (g.hp <= 0) knockOut()
    }
    return () => {
      battle.active = false
      battle.onKill = null
      battle.onHurt = null
      battle.pace = 1
      battle.mobs = []
    }
  }, [zone, inDungeon, seed])

  // nhặt đồ: 5 lần / giây là đủ
  useFrame((_, dt) => {
    stepRelicRegen(dt, battle.mobs.some(hunting))
    battle.pickupTimer += dt
    if (battle.pickupTimer < 0.2) return
    battle.pickupTimer = 0
    let g = null as ReturnType<typeof clone> | null
    let full = false
    for (const d of battle.pickups) {
      if (!d.alive || Math.hypot(d.x - player.x, d.z - player.z) > PICK_RADIUS) continue
      g ??= clone(useRpg.getState().game)
      if (pickUp(g, d.drop.item)) {
        const def = itemDef(d.drop.item.id)
        if (battle.onPick) battle.onPick(def.id, d.drop.item.qty)
        else addNum(player.x, 2.2, player.z, `${def.icon} ${def.name}`, '#f3e6c8')
        if (run.loot && def.kind === 'material') run.loot[def.id] = (run.loot[def.id] ?? 0) + d.drop.item.qty
        d.alive = false
      } else full = true
    }
    if (g) {
      useRpg.getState().setGame(g)
      sfx('coin')
    }
    if (full && battle.time - battle.fullWarned > 5) {
      battle.fullWarned = battle.time
      useRpg.getState().notify('Your bag is full! Sell or store items to pick up loot.', true)
    }
  })
  return null
}
