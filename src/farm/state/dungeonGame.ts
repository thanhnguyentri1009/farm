import { DUNGEON } from '../../shared/engine/config'

/*
 * Logic hầm ngục: quái, tầng, phần thưởng.
 * Số tầng tối đa = MAX_FLOOR (tạm 15). Chest xuất hiện ở tầng %5 (5, 10, 15).
 * Tầng 15 clear = victory → về farm với bonus.
 */

export const MAX_FLOOR = 15

export type MonsterKind = 'skeleton-minion' | 'skeleton-warrior' | 'skeleton-mage'

export type Monster = {
  id: number
  kind: MonsterKind
  hp: number
  maxHp: number
  /** idle: đứng yên; chase: đuổi; attack: đánh; dying: chết (chạy animation), biến mất sau stateTime hết */
  state: 'idle' | 'chase' | 'attack' | 'dying'
  /** thời gian còn lại trong trạng thái hiện tại (chỉ dùng cho 'dying') */
  stateTime: number
}

export type MonsterStats = {
  hp: number
  speed: number        // m/s
  damage: number       // mỗi lần đánh trúng player
  attackRange: number  // m, trong tầm này sẽ tấn công
  chaseRange: number   // m, trong tầm này sẽ đuổi
  attackCooldown: number // ms giữa 2 lần đánh
  xpReward: number
}

export const MONSTER_STATS: Record<MonsterKind, MonsterStats> = {
  'skeleton-minion':  { hp: 40,  speed: 1.8, damage: 6,  attackRange: 1.3, chaseRange: 8, attackCooldown: 1400, xpReward: 4 },
  'skeleton-warrior': { hp: 80,  speed: 1.5, damage: 12, attackRange: 1.5, chaseRange: 8, attackCooldown: 1600, xpReward: 8 },
  'skeleton-mage':    { hp: 55,  speed: 1.3, damage: 10, attackRange: 2.0, chaseRange: 10, attackCooldown: 1800, xpReward: 7 },
}

/** Ngẫu nhiên nhưng tất định theo (floor, index) để spawn giống nhau mỗi lần cùng tầng */
function hashRand(floor: number, i: number, salt: number): number {
  const s = Math.sin(floor * 374761 + i * 668265 + salt * 2654435) * 43758.5453
  return s - Math.floor(s)
}

/** Danh sách quái cần spawn cho tầng này */
export function spawnPlanForFloor(floor: number): { kind: MonsterKind; x: number; z: number }[] {
  const count = Math.min(3 + Math.floor(floor * 0.8), 8)  // 3-8 quái tuỳ tầng
  const list: { kind: MonsterKind; x: number; z: number }[] = []
  for (let i = 0; i < count; i++) {
    // Rải quanh phòng, tránh tâm (nơi player spawn)
    const angle = (i / count) * Math.PI * 2 + hashRand(floor, i, 1) * 0.6
    const minR = 4
    const maxR = Math.min(DUNGEON.width, DUNGEON.length) / 2 - 2
    const r = minR + hashRand(floor, i, 2) * (maxR - minR)
    const x = DUNGEON.cx + Math.cos(angle) * r
    const z = DUNGEON.cz + Math.sin(angle) * r
    // Loại quái mạnh dần theo tầng
    let kind: MonsterKind = 'skeleton-minion'
    if (floor >= 4 && hashRand(floor, i, 3) < 0.4) kind = 'skeleton-warrior'
    if (floor >= 7 && hashRand(floor, i, 4) < 0.3) kind = 'skeleton-mage'
    list.push({ kind, x, z })
  }
  return list
}

/** Scale HP quái theo tầng (càng sâu càng cứng) */
export function scaleHp(baseHp: number, floor: number): number {
  return Math.round(baseHp * (1 + 0.14 * (floor - 1)))
}

export function createMonstersForFloor(floor: number, startId: number): { monsters: Monster[]; positions: { x: number; z: number }[]; nextId: number } {
  const plan = spawnPlanForFloor(floor)
  const monsters: Monster[] = []
  const positions: { x: number; z: number }[] = []
  let id = startId
  for (const p of plan) {
    const stats = MONSTER_STATS[p.kind]
    const hp = scaleHp(stats.hp, floor)
    monsters.push({
      id: id++,
      kind: p.kind,
      hp,
      maxHp: hp,
      state: 'idle',
      stateTime: 0,
    })
    positions.push({ x: p.x, z: p.z })
  }
  return { monsters, positions, nextId: id }
}

/** Phần thưởng mở rương theo tầng — tạm thời chỉ coin, items sẽ thêm khi có hệ ore/gem */
export type ChestLoot = { coins: number; xp: number }

export function chestLoot(floor: number): ChestLoot {
  if (floor >= 15) return { coins: 3000, xp: 200 }   // tầng cuối: xịn
  if (floor >= 10) return { coins: 1200, xp: 90 }
  return { coins: 500, xp: 40 }  // floor 5
}

/** Vị trí chest / cầu thang: giữa phòng dungeon */
export const DUNGEON_CENTER = { x: DUNGEON.cx, z: DUNGEON.cz }
