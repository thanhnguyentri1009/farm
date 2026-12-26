import { sfx } from '../../core/audio'
import { rng, seedOf } from '../../core/rng'
import { addNum, battle, type Mob } from '../../entities/battle'
import { spawnRoster } from '../../entities/dungeons/brain'
import { TORCH_SECONDS, roots } from '../../entities/dungeons/rootHazards'
import { moveToward } from '../../entities/mobMove'
import { player } from '../../entities/playerState'
import { sampleField } from '../../systems/dungeons/floorShape'
import type { FloorLayout, Poi } from '../../systems/dungeons/layout'
import { useRpg } from '../../systems/rpgStore'
import { cave, useCave } from './caveRun'
import { live, progress } from './caveRooms'
import { denLabel, resetDenGoals, stepDenGoals, activateDen } from './denGoals'

/*
 * Mục tiêu riêng của Hầm Rễ Mục: sóc cướp hạt sáng, đuốc và ổ bào tử, câu đố vòng gỗ.
 * Trạng thái là biến module dựng lại mỗi tầng, view đọc trực tiếp trong useFrame.
 */

export const STEPS = 6
/** Xoay trụ i thì vòng nào quay mấy nấc. Mỗi lượt chọn một kiểu nối */
const WIRING = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[1, 1, 0], [0, 1, 0], [0, 1, 1]],
  [[1, 0, 0], [1, 1, 0], [0, 5, 1]],
  [[1, 0, 5], [0, 1, 0], [0, 0, 1]],
]
const HINT_AFTER = 90
const HINTS = 3
const RING_NAME = ['red', 'green', 'blue']

export const puzzle = {
  /** nấc của ba vòng; 0 = lá thẳng hàng */
  rings: [0, 0, 0],
  /** còn phải xoay mỗi trụ mấy lần (để gợi ý) */
  left: [0, 0, 0],
  wiring: 0,
  solved: false,
  time: 0,
  hints: 0,
}
type Thief = { poi: Poi; mob: Mob; t: number }
const thieves: Thief[] = []
let robbed = new Set<string>()

export function resetGoals(l: FloorLayout) {
  const { seed } = l
  const skip = l.goal.target !== 'rings'
  resetDenGoals(l)
  thieves.length = 0
  robbed = new Set()
  const r = rng(seedOf(seed, 'rings'))
  const wiring = Math.floor(r() * WIRING.length)
  // xáo từ thế đã giải nên lúc nào cũng giải được
  const left = [0, 0, 0].map(() => 1 + Math.floor(r() * 4))
  const rings = [0, 1, 2].map((k) => (STEPS * 9 - left.reduce((n, c, i) => n + c * WIRING[wiring][i][k], 0)) % STEPS)
  Object.assign(puzzle, { rings, left, wiring, solved: skip, time: 0, hints: 0 })
  if (!skip && rings.every((v) => v === 0)) turn(0)
}
function turn(i: number) {
  WIRING[puzzle.wiring][i].forEach((n, k) => (puzzle.rings[k] = (puzzle.rings[k] + n) % STEPS))
  puzzle.left[i] = (puzzle.left[i] + STEPS - 1) % STEPS
}

export const carried = (id: string) => thieves.some((t) => t.poi.id === id)

const ringIndex = (p: Poi) => live.built!.layout.pois.filter((x) => x.kind === 'ring').indexOf(p)

export function goalLabel(p: Poi): string | null {
  switch (p.kind) {
    case 'seed':
      return carried(p.id) ? null : 'Take the glowing seed'
    case 'valve':
      return 'Turn the sap valve'
    case 'torch':
      return roots.torch > TORCH_SECONDS - 4 ? null : roots.torch > 0 ? 'Relight your torch' : 'Take a torch'
    case 'spore-nest':
      return roots.torch > 0 ? 'Burn the spore nest' : 'Spore nest: needs a lit torch'
    case 'ring':
      return puzzle.solved ? null : `Turn the ${RING_NAME[ringIndex(p)]} post`
    case 'hint':
      return puzzle.solved || puzzle.time < HINT_AFTER ? null : puzzle.hints < HINTS ? 'Ask the fireflies for a hint' : 'Let the fireflies solve it'
    default:
      return denLabel(p)
  }
}

/** Trả về true nếu là điểm của hầm rễ */
export function useGoal(p: Poi): boolean {
  const st = useRpg.getState()
  switch (p.kind) {
    case 'seed':
    case 'valve':
      live.used.add(p.id)
      progress(p.kind === 'seed' ? 'Seeds recovered' : 'Valves turned')
      return true
    case 'torch':
      roots.torch = TORCH_SECONDS
      sfx('zap')
      return true
    case 'spore-nest':
      if (roots.torch <= 0) {
        st.notify('Too damp to burn by hand. Take a torch from the wall in the room before.', true)
        return true
      }
      live.used.add(p.id)
      for (const c of roots.clouds) if (c.nest && c.x === p.x && c.z === p.z) c.goneUntil = Infinity
      battle.shake = 0.3
      sfx('boom')
      progress('Nests burned')
      return true
    case 'ring':
      turn(ringIndex(p))
      sfx('mine')
      if (puzzle.rings.every((v) => v === 0)) solve()
      return true
    case 'hint': {
      if (puzzle.hints >= HINTS) {
        puzzle.rings.fill(0)
        solve()
        return true
      }
      puzzle.hints++
      const i = puzzle.left.findIndex((n) => n > 0)
      st.notify(`Hint ${puzzle.hints}/${HINTS}: turn the ${RING_NAME[i]} post ${puzzle.left[i]} time${puzzle.left[i] > 1 ? 's' : ''}.`)
      sfx('magic')
      return true
    }
    default:
      return activateDen(p)
  }
}
function solve() {
  puzzle.solved = true
  progress('Rings aligned')
}

const GRAB = 8
const FLEE = 10
export function stepGoals(dt: number) {
  const l = live.built!.layout
  const target = l.goal.target
  stepDenGoals()
  if (target === 'spore-nest') {
    const s = roots.torch > 0 ? Math.ceil(roots.torch) : null
    if (useCave.getState().torch !== s) useCave.setState({ torch: s })
  }
  if (target === 'rings' && !puzzle.solved && l.pois.some((p) => p.kind === 'rings' && p.room === live.room)) puzzle.time += dt
  if (target !== 'seed') return
  // lại gần hạt lần đầu: một con sóc chộp lấy rồi chạy
  for (const p of l.pois) {
    if (p.kind !== 'seed' || robbed.has(p.id) || p.room !== live.room || Math.hypot(p.x - player.x, p.z - player.z) > GRAB) continue
    robbed.add(p.id)
    const mob = spawnRoster('fang-squirrel', p.x, p.z, { level: l.level, room: p.room, difficulty: cave.difficulty })
    mob.state = 'chase'
    mob.brain!.act = 'flee'
    live.rooms[p.room].mobs.push(mob)
    thieves.push({ poi: p, mob, t: FLEE })
    addNum(p.x, 1.8, p.z, 'Stolen!', '#ffb347', true)
    sfx('pickup')
  }
  for (let i = thieves.length - 1; i >= 0; i--) {
    const t = thieves[i]
    t.t -= dt
    t.poi.x = t.mob.x
    t.poi.z = t.mob.z
    if (t.mob.state !== 'dead' && t.t > 0) {
      run(t.mob, dt)
      continue
    }
    // bị hạ hoặc đã mệt: đánh rơi hạt
    if (t.mob.brain) t.mob.brain.act = ''
    thieves.splice(i, 1)
    addNum(t.poi.x, 1.8, t.poi.z, 'Seed dropped', '#ffe27a', true)
  }
}

const ANGLES = [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, 3.1]
/** Chạy xa người chơi, bẻ hướng khi sắp đụng vách */
function run(m: Mob, dt: number) {
  if (m.stunUntil > battle.time) return
  const away = Math.atan2(m.x - player.x, m.z - player.z)
  let best = away
  for (const a of ANGLES) {
    const g = away + a
    if (sampleField(live.built!.field, m.x + Math.sin(g) * 2.4, m.z + Math.cos(g) * 2.4) > -0.9) continue
    best = g
    break
  }
  m.state = 'chase'
  m.y = Math.abs(Math.sin(battle.time * 9)) * 0.3
  moveToward(m, m.x + Math.sin(best) * 3, m.z + Math.cos(best) * 3, m.slowUntil > battle.time ? 2.6 : 5.2, dt)
}
