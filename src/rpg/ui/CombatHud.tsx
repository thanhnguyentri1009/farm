import { useEffect, useState } from 'react'
import { IS_MOBILE } from '../../shared/engine/config'
import { MONSTERS } from '../data/monsters'
import { SKILLS } from '../data/skills'
import { battle } from '../entities/battle'
import { combatInput, pc } from '../entities/playerCombat'
import { weaponKind } from '../systems/combat'
import { useRpg } from '../systems/rpgStore'
import { useWorld } from '../world/travel'

/*
 * Thanh kỹ năng 1–4, nút lăn né / đỡ cho cảm ứng, thanh máu trùm.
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

export function SkillBar() {
  const scene = useWorld((s) => s.scene)
  const level = useRpg((s) => s.game.level)
  const kind = useRpg((s) => weaponKind(s.game))
  const mp = useRpg((s) => s.game.mp)
  const on = scene !== 'town'
  useTicker(on)
  let boss: Boss = null
  for (const m of battle.mobs) if (MONSTERS[m.id].boss && m.state !== 'dead' && m.state !== 'idle') boss = { name: MONSTERS[m.id].name, hp: Math.max(0, m.hp), max: m.max }
  return (
    <>
      {boss && (
        <div className="rpg-boss">
          <b>{boss.name}</b>
          <div className="rpg-bar rpg-bar-hp">
            <div className="rpg-bar-fill" style={{ width: `${(boss.hp / boss.max) * 100}%` }} />
            <span>{Math.ceil(boss.hp)} / {boss.max}</span>
          </div>
        </div>
      )}
      <div className="rpg-skills">
        {SKILLS[kind].map((sk, i) => {
          const locked = level < sk.level
          const cd = pc.cds[i]
          return (
            <button
              key={sk.id}
              className={`rpg-skill${locked ? ' locked' : ''}${mp < sk.mp ? ' nomp' : ''}`}
              title={`${sk.name} — ${sk.desc} (${sk.mp} MP, ${sk.cd}s)`}
              onPointerDown={() => (combatInput.skill = i)}
            >
              <span className="icon">{locked ? '🔒' : sk.icon}</span>
              <kbd>{i + 1}</kbd>
              {locked ? <small>Lv {sk.level}</small> : cd > 0 && <span className="cd" style={{ height: `${(cd / sk.cd) * 100}%` }}>{Math.ceil(cd)}</span>}
            </button>
          )
        })}
        {IS_MOBILE && on && (
          <>
            <button className="rpg-skill" onPointerDown={() => (combatInput.dodge = true)}>
              <span className="icon">💨</span>
              <small>Dodge</small>
            </button>
            <button className="rpg-skill" onPointerDown={() => (combatInput.block = true)} onPointerUp={() => (combatInput.block = false)} onPointerLeave={() => (combatInput.block = false)}>
              <span className="icon">🛡️</span>
              <small>{kind === 'sword' ? 'Block' : 'Aim'}</small>
            </button>
          </>
        )}
      </div>
    </>
  )
}
