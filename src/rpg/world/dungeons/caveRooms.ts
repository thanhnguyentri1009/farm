import { sfx } from '../../core/audio'
import { dungeonOf, FLOORS, MID_BOSS_FLOOR } from '../../data/dungeons'
import { eliteAffixCount } from '../../data/dungeons/affixes'
import { rng, seedOf } from '../../core/rng'
import { addNum, addPickup, battle, killMob, run, type Mob } from '../../entities/battle'
import { armed, codexHook, isProp, spawnBoss, spawnCocoon, spawnRoster } from '../../entities/dungeons/brain'
import { FUSE, blast, hazards, hurtPct, resetHazards, stepHazards } from '../../entities/dungeons/hazards'
import { resetRoles, wake } from '../../entities/dungeons/roleAI'
import { player } from '../../entities/playerState'
import { playerFx } from '../../entities/playerFx'
import { gainXp, healPlayer } from '../../systems/character'
import { onDeath, recordDungeonKill } from '../../systems/combat'
import { roomSdf, sampleField } from '../../systems/dungeons/floorShape'
import type { Link, Poi, Room } from '../../systems/dungeons/layout'
import { killXp, rollDungeonLoot } from '../../systems/dungeons/loot'
import { completeFloor, progressOf, seeMonster, touchProgress } from '../../systems/dungeons/progress'
import type { BuiltFloor } from '../../systems/dungeons/floorGenerator'
import { useRpg } from '../../systems/rpgStore'
import { clone } from '../../systems/state'
import { CLASSES } from '../../data/classes'
import { useWorld } from '../travel'
import { denKill, dressWave, placeFixtures } from './denGoals'
import { startHold, stepHold } from './caveHold'
import { goalLabel, resetGoals, stepGoals, useGoal as runGoal } from './rootGoals'
import { cave, killerNote, leaveCave, lootSeedOf, notePick, useCave } from './caveRun'

/*
 * Luật chơi trong tầng: phòng khoá cửa, đợt quái, mục tiêu, hoàn thành, gục ngã.
 * Chạy cùng nhịp mô phỏng (battle.step); trạng thái là biến module dựng lại mỗi tầng, view đọc qua `live.version`.
 */

export type RoomLive = { visited: boolean; hinted: boolean; spawned: boolean; locked: boolean; cleared: boolean; wave: number; waveT: number; sprung: boolean; lit: boolean; mobs: Mob[]; since: number }
/** Rương đang bật nắp: bảng thưởng mở sau một nhịp */
export const LID_MS = 420

export const live = {
  built: null as BuiltFloor | null,
  rooms: [] as RoomLive[],
  room: 0,
  /** phòng nối trực tiếp với phòng hiện tại (kể cả nó) */
  visible: [0] as number[],
  used: new Set<string>(),
  /** hành lang còn chặn: cửa mục tiêu / cụm nấm */
  opened: new Set<Link>(),
  fuses: [] as { id: string; link: Link; x: number; z: number; t: number }[],
  /** trụ: thời gian đã đứng trong khu vực */
  held: 0,
  waveAt: 0,
  /** vị trí an toàn cuối (rơi khỏi bản đồ thì về đây) */
  safeX: 0,
  safeZ: 0,
  /** nắp rương đang mở (kể cả khi chưa nhận) */
  lid: false,
  castFrom: { x: 0, z: 0, hp: 0, t: 0 },
  version: 0,
}
// tầng đang CHƠI, không phải `cave.built`: khi màn hình đang tối dần thì cave.built đã là tầng kế
const layout = () => live.built!.layout
const bump = () => void live.version++

export function resetRooms(built: BuiltFloor) {
  live.built = built
  const l = layout()
  resetHazards(l)
  resetGoals(l)
  resetRoles()
  live.rooms = l.rooms.map((r) => ({ visited: r.i === 0, hinted: false, spawned: false, locked: false, cleared: !r.waves.length && r.i !== l.final, wave: 0, waveT: 0, sprung: false, lit: false, mobs: [], since: 0 }))
  Object.assign(live, { room: 0, visible: [0], used: new Set(), opened: new Set(), fuses: [], held: 0, waveAt: 0, lid: false, safeX: l.entry.x, safeZ: l.entry.z })
  live.castFrom.t = 0
  look(0)
  bump()
}

export const linkBlocked = (k: Link) => !!k.lock && !live.opened.has(k)
/** Đang giao tranh: có quái đuổi theo hoặc phòng đang khoá */
export const inFight = () => live.rooms[live.room]?.locked || battle.mobs.some((m) => armed(m) && m.state !== 'idle' && m.state !== 'patrol')
export const isBossFloor = () => cave.floor === MID_BOSS_FLOOR || cave.floor === FLOORS

export const setGoal = (patch: Partial<ReturnType<typeof useCave.getState>['goal']>) => useCave.setState((s) => ({ goal: { ...s.goal, ...patch } }))

/** Đổi phòng đang đứng: tính phòng thấy được, sinh sẵn quái của các phòng đó */
function look(i: number) {
  const l = layout()
  live.room = i
  live.visible = [i]
  for (const k of l.links) {
    if (k.a === i) live.visible.push(k.b)
    if (k.b === i) live.visible.push(k.a)
  }
  const st = live.rooms[i]
  if (!st.visited) st.visited = true
  for (const j of live.visible) {
    live.rooms[j].hinted = true
    populate(l.rooms[j])
  }
  useCave.setState({ roomsSeen: live.rooms.filter((r) => r.visited).length })
  bump()
}

function populate(r: Room) {
  const st = live.rooms[r.i]
  if (st.spawned) return
  st.spawned = true
  const l = layout()
  const o = { level: l.level, room: r.i, difficulty: cave.difficulty }
  for (const p of l.pois) if (p.kind === 'cocoon' && p.room === r.i) spawnCocoon(p.x, p.z, r.i, l.level, cave.difficulty)
  placeFixtures(l, r)
  if (r.i === l.final && l.goal.type === 'boss') {
    st.mobs = spawnBoss(dungeonOf(cave.dungeon), cave.floor === FLOORS ? 'final' : 'mid', r.x, r.z + 4, r.i, cave.difficulty)
    return
  }
  spawnWave(r, st, 0, o)
}

function spawnWave(r: Room, st: RoomLive, i: number, o: { level: number; room: number; difficulty: typeof cave.difficulty }) {
  const wave = r.waves[i]
  if (!wave) return
  const rand = rng(seedOf(layout().seed, r.i, i))
  const fresh = wave.map((s) => spawnRoster(s.id, s.x, s.z, { ...o, elite: s.elite ? eliteAffixCount(cave.floor) : 0, rand }))
  st.mobs.push(...fresh)
  dressWave(layout(), r, i, fresh)
  st.wave = i + 1
  st.waveT = 0
}

/** Cách mọi cửa của phòng ít nhất `d` m và đã ở trong phòng */
function deepIn(r: Room, d: number) {
  if (roomSdf(r, player.x, player.z) > -0.5) return false
  for (const k of layout().links) for (const g of k.gates) if (g.room === r.i && Math.hypot(g.x - player.x, g.z - player.z) < d) return false
  return true
}

let scan = 0
export function stepRooms(dt: number) {
  const ui = useCave.getState()
  if (!live.built || ui.phase === 'down' || useWorld.getState().fading) return
  stepHazards(dt)
  stepGoals(dt)
  stepFuses(dt)
  stepCast(dt)
  const l = layout()
  const here = l.rooms[live.room]
  const st = live.rooms[live.room]
  st.since += dt

  if ((scan += dt) > 0.1) {
    scan = 0
    // rơi khỏi hang (lỗi va chạm): về chỗ an toàn cuối, mất 10% HP
    const d = sampleField(live.built.field, player.x, player.z)
    if (d > 0.4) {
      player.x = live.safeX
      player.z = live.safeZ
      hurtPct(0.1, true)
    } else if (d < -0.5) {
      live.safeX = player.x
      live.safeZ = player.z
    }
    if (roomSdf(here, player.x, player.z) > 0) {
      const r = l.rooms.find((q) => q.i !== here.i && roomSdf(q, player.x, player.z) < -0.5)
      if (r) return look(r.i)
    }
  }

  const hold = here.i === l.final && l.goal.seconds !== undefined
  const bossRoom = here.i === l.final && l.goal.type === 'boss'
  if (!st.cleared && !st.locked && ui.phase === 'playing' && (st.mobs.length || hold) && deepIn(here, bossRoom ? 5 : 3)) {
    lockRoom(st, bossRoom)
    if (hold) startHold(here)
  }
  if (st.locked) fight(here, st, dt, hold)
  // tới nơi: mục tiêu "đến đỉnh dốc" hoặc đã xong mục tiêu và bước vào phòng cuối
  if (ui.phase === 'playing' && here.i === l.final && !st.locked && st.cleared === false && !st.mobs.length && !hold && deepIn(here, 2)) finishFloor()
}

function lockRoom(st: RoomLive, boss: boolean) {
  st.locked = true
  st.since = 0
  sfx('door')
  useCave.setState({ locked: true })
  for (const m of st.mobs) {
    if (m.state === 'dead') continue
    if (m.boss) {
      m.state = 'recover'
      m.timer = progressOf(useRpg.getState().game, cave.dungeon).clears || cave.retried ? 1 : 2.2
    } else if (m.brain && m.state === 'idle' && !m.brain.asleep) wake(m, m.brain)
  }
  if (boss) {
    const d = dungeonOf(cave.dungeon)
    const b = cave.floor === FLOORS ? d.finalBoss : d.midBoss
    useRpg.getState().notify(`${b.name} — ${b.title}`)
    battle.shake = 0.4
  }
  bump()
}

function fight(r: Room, st: RoomLive, dt: number, hold: boolean) {
  const l = layout()
  let alive = 0
  let last: Mob | null = null
  for (const m of st.mobs) if (m.state !== 'dead') {
    alive++
    last = m
  }
  if (hold) return stepHold(r, st, dt, alive)
  st.waveT += dt
  if (r.waves[st.wave] && (alive <= 1 || st.waveT > 20)) {
    spawnWave(r, st, st.wave, { level: l.level, room: r.i, difficulty: cave.difficulty })
    for (const m of st.mobs) if (m.state === 'idle') wake(m, m.brain!)
    return
  }
  // quái cuối phòng: sau 15 giây hiện dấu để khỏi đi tìm
  if (alive === 1 && last && st.since > 15 && Math.floor(st.since) !== Math.floor(st.since - dt) && Math.floor(st.since) % 3 === 0) addNum(last.x, 2.6, last.z, '▼', '#ffb347', true)
  if (alive) return
  st.locked = false
  st.cleared = true
  useCave.setState({ locked: false })
  sfx('door')
  bump()
  if (r.i === l.final) finishFloor()
}

/** Đạt mục tiêu cuối: ghi hoàn thành NGAY, trước khi mở rương */
export function finishFloor() {
  const l = layout()
  const st = live.rooms[l.final]
  st.cleared = true
  st.locked = false
  const g = clone(useRpg.getState().game)
  completeFloor(g, cave.dungeon, cave.floor, (performance.now() - cave.stats.floorAt) / 1000)
  if (!cave.stats.floors.includes(cave.floor)) cave.stats.floors.push(cave.floor)
  useRpg.getState().setGame(g, true)
  // xong tầng: tắt đạn, vùng nguy hiểm, độc còn sót
  for (const s of battle.shots) if (!s.player) s.alive = false
  for (const k of battle.marks) k.alive = false
  useCave.setState((s) => ({ phase: 'done', locked: false, goal: { ...s.goal, done: true, count: s.goal.need, seconds: null } }))
  playerFx.cheer++
  sfx('level')
  bump()
}

/** Tiến độ mục tiêu đếm được (chìa, cần gạt, nấm đèn, kén, cụm nấm); đủ thì mở cửa phòng cuối */
export function progress(what: string) {
  const { goal } = useCave.getState()
  if (goal.done) return
  const count = goal.count + 1
  setGoal({ count, done: count >= goal.need })
  const st = useRpg.getState()
  if (count < goal.need) {
    st.notify(`${what} ${count}/${goal.need}`)
    sfx('success')
    return
  }
  for (const k of layout().links) if (k.lock === 'goal') live.opened.add(k)
  st.notify('The way to the last chamber opens.')
  sfx('door')
  bump()
}

// ─── tương tác ───

export function useablePoi(p: Poi): string | null {
  const ui = useCave.getState()
  if (live.used.has(p.id)) return null
  switch (p.kind) {
    case 'exit':
      return inFight() ? null : 'Leave the dungeon'
    case 'spring':
      return 'Rest at the spring (+35% HP and MP)'
    case 'key':
      return 'Take the slimy key'
    case 'lever':
      return 'Pull the drain lever'
    case 'lamp':
      return 'Wake the lamp mushroom'
    case 'cluster':
      return 'Light the mushroom cluster'
    case 'chest':
      return ui.phase !== 'done' ? null : ui.claimed ? 'Look in the chest' : 'Open the chest'
    case 'portal':
      return ui.phase === 'done' ? (cave.floor < FLOORS ? 'Go deeper or leave' : 'Leave the dungeon') : null
    default:
      return goalLabel(p)
  }
}

export function usePoi(id: string) {
  const p = layout().pois.find((x) => x.id === id)
  if (!p || !useablePoi(p)) return
  const st = useRpg.getState()
  switch (p.kind) {
    case 'exit':
      return leaveCave()
    case 'chest':
      if (useCave.getState().claimed) return st.notify('Reward already taken')
      if (live.lid) return
      // nắp bật lên, ánh sáng toả ra rồi mới hiện bảng
      live.lid = true
      sfx('open')
      setTimeout(() => {
        live.lid = false
        if (useCave.getState().phase === 'done' && !useWorld.getState().fading && !useRpg.getState().panel) useRpg.getState().openPanel('cave-chest')
      }, LID_MS)
      return
    case 'portal':
      return st.openPanel('cave-floor')
    case 'spring': {
      live.used.add(id)
      st.act((g) => healPlayer(g, 0.35), { save: true })
      sfx('magic')
      break
    }
    case 'cluster': {
      const link = layout().links.find((k) => k.lock === 'cluster' && k.a === p.room)!
      live.used.add(id)
      live.fuses.push({ id, link, x: p.x, z: p.z, t: 0 })
      sfx('ice')
      break
    }
    default:
      if (runGoal(p)) break
      live.used.add(id)
      if (p.kind === 'lamp') live.rooms[p.room].lit = true
      if (p.kind === 'lever' && useCave.getState().goal.count + 1 >= useCave.getState().goal.need) hazards.drained = true
      progress(p.kind === 'lamp' ? 'Lamps lit' : p.kind === 'lever' ? 'Levers pulled' : 'Found')
  }
  bump()
}

function stepFuses(dt: number) {
  for (const f of live.fuses) {
    f.t += dt
    if (f.t < FUSE) continue
    live.opened.add(f.link)
    blast(f.x, f.z, 2.4)
    progress('Clusters blown')
    bump()
  }
  if (live.fuses.some((f) => f.t >= FUSE)) live.fuses = live.fuses.filter((f) => f.t < FUSE)
}

/** Cuộn về thành: niệm 4 giây, ngoài giao tranh, không ở phòng trùm chưa xong */
export const CAST_SECONDS = 4
export function startCast(): string {
  if (inFight()) return 'You cannot use this in a fight.'
  if (isBossFloor() && live.room === layout().final && useCave.getState().phase !== 'done') return 'The scroll does not work in a boss chamber.'
  Object.assign(live.castFrom, { x: player.x, z: player.z, hp: useRpg.getState().game.hp, t: 1e-6 })
  useCave.setState({ cast: 0 })
  sfx('magic')
  return ''
}
export const castHook = { done: () => {} }
function stepCast(dt: number) {
  const c = live.castFrom
  if (c.t <= 0) return
  if (Math.hypot(player.x - c.x, player.z - c.z) > 0.6 || useRpg.getState().game.hp < c.hp || inFight()) {
    c.t = 0
    useCave.setState({ cast: null })
    useRpg.getState().notify('The scroll was interrupted.', true)
    return
  }
  c.t += dt
  const u = Math.min(1, c.t / CAST_SECONDS)
  const shown = Math.round(u * 40) / 40
  if (useCave.getState().cast !== shown) useCave.setState({ cast: shown })
  if (u >= 1) {
    c.t = 0
    castHook.done()
  }
}

// ─── hạ quái, gục ngã ───

/** Vật phá được tính vào mục tiêu */
const BROKEN: Record<string, string> = { cocoon: 'Cocoons destroyed', 'goblin-forge': 'Forges destroyed' }

export function hookBattle() {
  battle.step = stepRooms
  battle.reward = (m) => {
    const b = m.brain
    if (!b) return false
    const st = useRpg.getState()
    denKill(m)
    const prop = BROKEN[m.id]
    if (prop) {
      progress(prop)
      sfx('boom')
      return true
    }
    if (b.kind === 'mid' || b.kind === 'final') {
      // trùm ngã thì lính biến mất, đạn và vùng nguy hiểm tắt ngay
      for (const o of battle.mobs) if (o.minion && o.state !== 'dead' && o.brain) {
        o.brain.xp = 0
        killMob(o)
      }
    }
    if (m.minion && (b.xp === 0 || m.boss)) return true
    const g = clone(st.game)
    const { difficulty } = cave
    const base = m.minion ? Math.ceil(b.xp / 2) : b.xp
    const xp = killXp(base, g.level, m.level, difficulty)
    const lv = gainXp(g, xp)
    recordDungeonKill(g, m.id, codexId(m), b.kind === 'elite', cave.dungeon)
    cave.stats.kills++
    cave.stats.floorKills++
    cave.stats.xp += xp
    cave.stats.floorXp += xp
    addNum(m.x, 1.8, m.z, `+${xp} XP`, '#b6ff8a')
    if (!m.minion) {
      const loot = rollDungeonLoot(g, lootSeedOf(m.uid), { mat: b.mat, bossMat: b.bossMat, level: m.level, kind: b.kind, difficulty, own: CLASSES[g.classId].weaponType })
      g.gold += loot.gold
      cave.stats.gold += loot.gold
      addNum(m.x, 1.4, m.z, `+${loot.gold} g`, '#ffd34d')
      for (const item of loot.items) {
        addPickup(m.x, m.z, { kind: 'item', item })
        if (item.rarity) cave.stats.gear.push(item)
      }
    }
    st.setGame(g, lv > 0 || !!m.boss)
    if (lv > 0) {
      st.notify(`Level up! You are now level ${g.level}. +${lv * 3} stat points (P)`)
      sfx('level')
      playerFx.cheer++
    }
    sfx('hit')
    return true
  }
  battle.onPick = notePick
  battle.onDown = () => {
    const ui = useCave.getState()
    if (ui.phase === 'down') return true
    const st = useRpg.getState()
    const g = clone(st.game)
    if (ui.phase === 'done' || (isBossFloor() && live.rooms[layout().final].mobs.length > 0 && live.rooms[layout().final].mobs.every((m) => m.state === 'dead'))) {
      // gục cùng lúc với trùm: tính thắng với 1 HP
      g.hp = 1
      st.setGame(g)
      return true
    }
    const note = killerNote()
    const r = onDeath(g, run.loot)
    if (run.loot) for (const [id, n] of Object.entries(r.lost)) run.loot[id] -= n
    touchProgress(g, cave.dungeon).deaths++
    cave.stats.deaths++
    st.setGame(g, true)
    playerFx.dead = true
    sfx('fail')
    useCave.setState({
      phase: 'down', cast: null,
      defeat: { ...note, gold: r.goldLost, lost: Object.entries(r.lost).filter(([, n]) => n > 0).map(([id, n]) => ({ id, n })), retry: cave.floor === FLOORS && live.room === layout().final && !cave.retried },
    })
    setTimeout(() => useRpg.getState().openPanel('cave-defeat'), 900)
    return true
  }
  codexHook.weak = (id) => {
    const c = useRpg.getState().game.dungeon.codex[id]
    if (c?.weak) return
    const g = clone(useRpg.getState().game)
    seeMonster(g, id)
    g.dungeon.codex[id].weak = true
    useRpg.getState().setGame(g)
  }
  return () => {
    battle.step = null
    battle.reward = null
    battle.onDown = null
    battle.onPick = null
    codexHook.weak = null
  }
}

/** Đánh lại trùm cuối ngay từ cửa phòng (một lần mỗi lượt): trùm đầy máu, người chơi còn 50% */
export function retryBoss() {
  cave.retried = true
  const l = layout()
  const st = live.rooms[l.final]
  battle.mobs = battle.mobs.filter((m) => m.brain?.room !== l.final)
  for (const s of battle.shots) s.alive = false
  for (const k of battle.marks) k.alive = false
  battle.version++
  Object.assign(st, { locked: false, spawned: false, mobs: [], since: 0 })
  const g = l.links.find((k) => k.b === l.final)!.gates[0]
  player.x = g.x
  player.z = g.z
  playerFx.dead = false
  look(l.links.find((k) => k.b === l.final)!.a)
  useCave.setState({ phase: 'playing', defeat: null, locked: false })
  useRpg.getState().openPanel(null)
}

/** Ghi sổ quái những con đang thấy gần người chơi (gọi thưa) */
export function noteSeen() {
  const st = useRpg.getState()
  const codex = st.game.dungeon.codex
  const fresh = [...new Set(battle.mobs.filter((m) => m.brain && !isProp(m) && m.state !== 'dead' && Math.hypot(m.x - player.x, m.z - player.z) < 14).map((m) => codexId(m)))].filter((id) => !codex[id]?.seen)
  if (!fresh.length) return
  const g = clone(st.game)
  for (const id of fresh) seeMonster(g, id)
  st.setGame(g)
}
export const codexId = (m: Mob) => (m.id === 'twin-red' || m.id === 'twin-blue' ? 'twin-slime' : m.id)
