import { CLASSES } from '../data/classes'
import { useEffect, useState } from 'react'
import { IS_MOBILE } from '../../shared/engine/config'
import { MONSTERS } from '../data/monsters'
import { BLOCKS, SKILLS, SKILL_KEYS } from '../data/skills'
import { battle } from '../entities/battle'
import { combatInput, pc } from '../entities/playerCombat'
import { weaponKind } from '../systems/combat'
import { useRpg } from '../systems/rpgStore'
import { useWorld } from '../world/travel'

/*
 * Thanh kỹ năng Z X C V, nút lăn né / đỡ cho cảm ứng, thanh máu trùm.
 * Thanh kỹ năng hiện ở mọi nơi; nút lăn né / đỡ chỉ hiện ở nơi có quái.
 * Hồi chiêu đọc từ biến module 10 lần / giây, không qua store; trong thị trấn chỉ vẽ lại khi đang hồi chiêu.
 */

type Boss = { name: string; hp: number; max: number } | null

function useTicker(always: boolean) {
  const [, set] = useState(0)
  useEffect(() => {
    let was = false
    const t = setInterval(() => {
      const busy = always || pc.cds.some((c) => c > 0)
      if (busy || was) set((n) => n + 1) // thêm một nhịp sau cùng để xoá số đếm
      was = busy
    }, 100)
    return () => clearInterval(t)
  }, [always])
}

/** Thanh máu trùm (giữa phía trên); cập nhật theo nhịp của thanh kỹ năng */
export function BossBar() {
  const scene = useWorld((s) => s.scene)
  useTicker(scene !== 'town')
  let boss: Boss = null
  for (const m of battle.mobs) if (MONSTERS[m.id].boss && m.state !== 'dead' && m.state !== 'idle') boss = { name: MONSTERS[m.id].name, hp: Math.max(0, m.hp), max: m.max }
  if (!boss) return null
  return (
    <div className="rpg-boss">
      <b>{boss.name}</b>
      <div className="rpg-bar rpg-bar-hp">
        <div className="rpg-bar-fill" style={{ width: `${(boss.hp / boss.max) * 100}%` }} />
        <span>{Math.ceil(boss.hp)} / {boss.max}</span>
      </div>
    </div>
  )
}

export function SkillBar() {
  const scene = useWorld((s) => s.scene)
  const level = useRpg((s) => s.game.level)
  const equipped = useRpg((s) => weaponKind(s.game))
  const classKind = useRpg((s) => CLASSES[s.game.classId].weaponType)
  const upcoming = useRpg((s) => CLASSES[s.game.classId].upcoming)
  // tay không: vẫn hiện bộ kỹ năng của class nhưng khoá, nhắc đi mua vũ khí
  const kind = equipped ?? classKind
  const unarmed = equipped === null
  const mp = useRpg((s) => s.game.mp)
  const on = scene !== 'town'
  useTicker(on)
  return (
    <>
      <div className={`rpg-skills${unarmed ? ' unarmed' : ''}`} title={unarmed ? 'No weapon: buy one for your class to unlock skills' : undefined}>
        {SKILLS[kind].map((sk, i) => {
          const locked = unarmed || level < sk.level
          const cd = pc.cds[i]
          return (
            <button
              key={sk.id}
              className={`rpg-skill${locked ? ' locked' : ''}${mp < sk.mp ? ' nomp' : ''}`}
              title={`${sk.name} — ${sk.desc} (${sk.mp} MP, ${sk.cd}s)`}
              onPointerDown={() => (combatInput.skill = i)}
            >
              <span className="icon">{locked ? '🔒' : sk.icon}</span>
              <kbd>{SKILL_KEYS[i]}</kbd>
              {locked ? <small>{unarmed ? 'No weapon' : `Lv ${sk.level}`}</small> : cd > 0 && <span className="cd" style={{ height: `${(cd / sk.cd) * 100}%` }}>{Math.ceil(cd)}</span>}
            </button>
          )
        })}
        {/* class mới: kỹ năng chưa làm, hiện ô khoá "Soon" */}
        {SKILLS[kind].length === 0 &&
          upcoming?.map((sk, i) => (
            <button key={sk.name} className="rpg-skill locked" title={`${sk.name} — ${sk.desc} (coming soon)`}>
              <span className="icon">{sk.icon}</span>
              <kbd>{SKILL_KEYS[i]}</kbd>
              <small>Soon</small>
            </button>
          ))}
        {IS_MOBILE && on && (
          <>
            <button className="rpg-skill" onPointerDown={() => (combatInput.dodge = true)}>
              <span className="icon">💨</span>
              <small>Dodge</small>
            </button>
            <button className="rpg-skill" onPointerDown={() => (combatInput.block = true)} onPointerUp={() => (combatInput.block = false)} onPointerLeave={() => (combatInput.block = false)}>
              <span className="icon">🛡️</span>
              <small>{BLOCKS[kind] ? 'Block' : 'Aim'}</small>
            </button>
          </>
        )}
      </div>
    </>
  )
}
