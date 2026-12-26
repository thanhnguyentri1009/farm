import { rng, seedOf } from '../../core/rng'
import { sfx } from '../../core/audio'
import { battle, killMob, removeMobs } from '../../entities/battle'
import { spawnRoster } from '../../entities/dungeons/brain'
import { hazards } from '../../entities/dungeons/hazards'
import { plantWard, roots } from '../../entities/dungeons/rootHazards'
import { player } from '../../entities/playerState'
import { encounter } from '../../systems/dungeons/encounter'
import { roomSdf } from '../../systems/dungeons/floorShape'
import type { Room } from '../../systems/dungeons/layout'
import { useRpg } from '../../systems/rpgStore'
import { cave, useCave } from './caveRun'
import { finishFloor, live, setGoal, type RoomLive } from './caveRooms'

/* Mục tiêu giữ chỗ: trụ trong phòng (nhầy dâng dần) và bảo vệ mầm sáng (quái đến từ hai phía). */

const WAVE_EVERY = 9
/** Giữ mầm: không dùng quái đứng yên hay quái chỉ hồi máu */
const IDLE_ROLES = ['hunter-vine', 'rot-spirit']

/** Phòng cuối vừa khoá cửa */
export function startHold(r: Room) {
  if (live.built!.layout.goal.type !== 'defend') return
  plantWard(r.x, r.z, live.built!.layout.level)
  useRpg.getState().notify('Protect the sprout! Monsters come from both sides.')
}

/** Chỉ tính giờ khi đứng trong khu vực; mỗi 9 giây thêm quái */
export function stepHold(r: Room, st: RoomLive, dt: number, alive: number) {
  const l = live.built!.layout
  const defend = l.goal.type === 'defend'
  const need = l.goal.seconds ?? 60
  if (roomSdf(r, player.x, player.z) < 0) live.held += dt
  if (!defend) hazards.tide = Math.min(1.15, (live.held / need) * 1.35 - 0.15)
  const left = Math.max(0, Math.ceil(need - live.held))
  const ward = defend ? Math.ceil((roots.ward.hp / roots.ward.max) * 20) * 5 : null
  const goal = useCave.getState().goal
  if (goal.seconds !== left || goal.ward !== ward) setGoal({ seconds: left, ward })
  if (defend && roots.ward.hp <= 0) return wither(r, st)
  live.waveAt -= dt
  if (live.waveAt <= 0 && alive < 5 && left > 4) {
    live.waveAt = WAVE_EVERY
    const rand = rng(seedOf(l.seed, 'hold', Math.floor(live.held)))
    const picks = encounter(rand, cave.dungeon, cave.floor, false)[0].filter((p) => !defend || !IDLE_ROLES.includes(p.id)).slice(0, 3)
    if (defend && !picks.length) picks.push({ id: 'shroom-runner', elite: false }, { id: 'shroom-runner', elite: false })
    picks.forEach((p, i) => {
      // giữ mầm: hai phía trái / phải thay phiên; trụ: toả quanh phòng
      const a = defend ? (i % 2 ? 1.57 : -1.57) + (rand() - 0.5) * 0.7 : rand() * 6.28 + i * 2.1
      const m = spawnRoster(p.id, r.x + Math.sin(a) * r.hw * 0.75, r.z + Math.cos(a) * r.hw * 0.75, { level: l.level, room: r.i, difficulty: cave.difficulty })
      m.state = 'chase'
      st.mobs.push(m)
    })
  }
  if (live.held < need) return
  for (const m of battle.mobs) if (m.brain?.room === r.i && m.state !== 'dead') {
    m.minion = true
    killMob(m)
  }
  hazards.tide = -1
  roots.ward.on = false
  finishFloor()
}

/** Mầm héo: phòng mở ra và làm lại từ đầu, không mất gì thêm */
function wither(r: Room, st: RoomLive) {
  roots.ward.on = false
  removeMobs((m) => m.brain?.room === r.i)
  Object.assign(st, { locked: false, mobs: [], since: 0 })
  live.held = live.waveAt = 0
  // ra khỏi giữa phòng để phải bước vào lại mới bắt đầu
  const gate = live.built!.layout.links.find((k) => k.b === r.i)!.gates[1]
  player.x = gate.x
  player.z = gate.z
  setGoal({ seconds: live.built!.layout.goal.seconds ?? null, ward: null })
  useCave.setState({ locked: false })
  useRpg.getState().notify('The sprout withered. Step in to try again.', true)
  sfx('fail')
  live.version++
}
