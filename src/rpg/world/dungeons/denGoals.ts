import { sfx } from '../../core/audio'
import { rng, seedOf, shuffle } from '../../core/rng'
import { addNum, battle, type Mob } from '../../entities/battle'
import { spawnFixture, spawnRoster } from '../../entities/dungeons/brain'
import { den, throwBomb } from '../../entities/dungeons/denHazards'
import { hurtPct } from '../../entities/dungeons/hazards'
import type { FloorLayout, Poi, Room } from '../../systems/dungeons/layout'
import { useRpg } from '../../systems/rpgStore'
import { cave, useCave } from './caveRun'
import { live, progress, setGoal } from './caveRooms'

/*
 * Mục tiêu riêng của tổ goblin: thùng tiếp tế có bom, lồng giam, vòng bùa, vệ sĩ tinh anh; và chuẩn bị lính cho mỗi phòng
 * (ai ngủ gật, ai cầm còi). Trạng thái là biến module dựng lại mỗi tầng, view đọc trực tiếp trong useFrame.
 */

/** Màu và dấu của ba thầy bùa: dấu khác nhau để người mù màu vẫn phân biệt được */
export const HUES = [
  { name: 'red', sign: 'circle', color: '#ff5a48' },
  { name: 'blue', sign: 'square', color: '#4aa8ff' },
  { name: 'green', sign: 'triangle', color: '#6be05a' },
] as const
/** Sai bấy nhiêu lần thì chỉ luôn con kế tiếp */
const HELP_AFTER = 2

export const hex = { order: [0, 1, 2], step: 0, fails: 0, solved: true, fallen: [] as { x: number; z: number; hue: number }[], back: false }
/** Lồng đã mở: id → lúc mở (dân làng chạy ra rồi khuất dần) */
export const freed = new Map<string, number>()
let keyed = new Set<number>()

export function resetDenGoals(l: FloorLayout) {
  freed.clear()
  keyed = new Set()
  Object.assign(hex, { order: shuffle(rng(seedOf(l.seed, 'hex')), [0, 1, 2]), step: 0, fails: 0, solved: l.goal.target !== 'hex', fallen: [], back: false })
  useCave.setState({ bombs: 0 })
}

/** Chỉ goblin biết thổi còi */
const BUGLERS = ['den-scout', 'den-warrior']
/** Vừa sinh một đợt quái: ai ngủ, ai cầm còi, ai mang màu bùa, hai vệ sĩ nào đi cặp */
export function dressWave(l: FloorLayout, r: Room, wave: number, mobs: Mob[]) {
  if (l.dungeon !== 'goblin_den') return
  if (l.goal.target === 'hex' && r.kind === 'objective') return mobs.forEach((m, i) => void (m.brain!.hue = i))
  if (r.i === l.final) {
    if (l.goal.type === 'elite' && mobs.length === 2) {
      mobs[0].brain!.pair = mobs[1]
      mobs[1].brain!.pair = mobs[0]
    }
    if (l.goal.type === 'survive') {
      setGoal({ count: wave })
      if (wave) useRpg.getState().notify(`Wave ${wave + 1} of ${l.goal.count}`)
    }
    return
  }
  // trạm gác: hai phần ba lính ngủ, nhìn lưng mà đánh lén
  if (l.floor === 1) return mobs.forEach((m) => void (m.brain!.asleep = battle.rand() < 0.66))
  if (wave || r.kind === 'objective') return
  const bugler = mobs.find((m) => !m.elite && BUGLERS.includes(m.id))
  if (bugler && battle.rand() < 0.6) bugler.brain!.horn = true
}

/** Đồ đứng yên của phòng: lò rèn, mâm thịt trong bếp */
export function placeFixtures(l: FloorLayout, r: Room) {
  for (const p of l.pois) if (p.kind === 'forge' && p.room === r.i) spawnFixture('goblin-forge', p.x, p.z, r.i, l.level, cave.difficulty)
  if (r.i === l.final) for (const p of l.plates ?? []) spawnFixture('meat-plate', p.x, p.z, r.i, l.level, cave.difficulty)
}

export function denLabel(p: Poi): string | null {
  switch (p.kind) {
    case 'crate':
      return 'Search the supply crate'
    case 'cage':
      return freed.has(p.id) ? null : keyed.has(p.room) ? 'Open the cage' : 'Locked cage: a guard here has the key'
    case 'hex':
      return hex.solved ? null : 'Read the painted board'
    default:
      return null
  }
}

/** Trả về true nếu là điểm của tổ goblin */
export function activateDen(p: Poi): boolean {
  const st = useRpg.getState()
  switch (p.kind) {
    case 'crate':
      live.used.add(p.id)
      den.bombs++
      addNum(p.x, 1.6, p.z, '+1 stun bomb', '#ffe27a', true)
      progress('Crates found')
      return true
    case 'cage':
      if (!keyed.has(p.room)) {
        st.notify('The cage is locked. Defeat the guards in this chamber for the key.', true)
        return true
      }
      live.used.add(p.id)
      freed.set(p.id, battle.time)
      addNum(p.x, 2, p.z, 'Thank you!', '#c8f5d2', true)
      sfx('open')
      progress('Villagers freed')
      return true
    case 'hex':
      st.notify(`Painted on the board: ${hex.order.map((i) => `${HUES[i].name} ${HUES[i].sign}`).join(' → ')}`)
      sfx('pickup')
      return true
    case 'lever':
      // gạt xong thì chông trong phòng đó tắt hẳn
      for (const s of den.spikes) if (s.room === p.room) s.off = true
      return false
    default:
      return false
  }
}

/** Quái vừa ngã: thầy bùa đúng / sai thứ tự, vệ sĩ tinh anh */
export function denKill(m: Mob) {
  const b = m.brain!
  const goal = live.built!.layout.goal
  if (goal.type === 'elite' && b.kind === 'elite' && b.room === live.built!.layout.final) setGoal({ count: useCave.getState().goal.count + 1 })
  if (b.hue < 0 || hex.solved) return
  hex.fallen.push({ x: m.homeX, z: m.homeZ, hue: b.hue })
  if (b.hue === hex.order[hex.step] && !hex.back) {
    hex.step++
    addNum(m.x, 2.6, m.z, `${hex.step}/3`, HUES[b.hue].color, true)
    if (hex.step < 3) return sfx('success')
    hex.solved = true
    return progress('Hex broken')
  }
  // sai: cả ba đứng dậy (làm ở bước kế, không sinh quái giữa lúc đang duyệt danh sách)
  hex.back = true
}

export function stepDenGoals() {
  const l = live.built!.layout
  if (useCave.getState().bombs !== den.bombs) useCave.setState({ bombs: den.bombs })
  if (l.goal.target === 'cage')
    for (const p of l.pois) {
      if (p.kind !== 'cage' || keyed.has(p.room) || !live.rooms[p.room].cleared) continue
      keyed.add(p.room)
      useRpg.getState().notify('You found the cage key.')
      sfx('pickup')
    }
  if (!hex.back) return
  hex.back = false
  hex.step = 0
  hex.fails++
  const r = l.rooms.find((q) => q.kind === 'objective') ?? l.rooms[live.room]
  for (const f of hex.fallen) {
    const m = spawnRoster('goblin-shaman', f.x, f.z, { level: l.level, room: r.i, difficulty: cave.difficulty, minion: true })
    // con dựng lại không cho thưởng thêm
    m.brain!.xp = 0
    m.brain!.hue = f.hue
    m.state = 'chase'
    live.rooms[r.i].mobs.push(m)
  }
  hex.fallen = []
  hurtPct(0.08, true)
  useRpg.getState().notify('Wrong order! The hex brings them back.', true)
  sfx('fail')
}
/** Con thầy bùa kế tiếp cần hạ, chỉ hiện khi đã sai nhiều lần */
export const hintHue = () => (!hex.solved && hex.fails >= HELP_AFTER ? hex.order[hex.step] : -1)

/** Nút / phím B */
export function tossBomb() {
  if (useCave.getState().phase === 'playing' && throwBomb()) useCave.setState({ bombs: den.bombs })
}
