/*
 * Quái vật (đặc tả mục 13). Hình dáng dựng bằng khối trong entities/monsterModels; ở đây chỉ có số liệu và kiểu dáng.
 */

export type MonsterShape = 'slime' | 'beast' | 'humanoid' | 'flyer' | 'golem' | 'dragon' | 'spider' | 'ghost'
export type MonsterDef = {
  id: string
  name: string
  zone: number
  level: number
  hp: number
  atk: number
  def: number
  xp: number
  boss?: boolean
  mat: string
  shape: MonsterShape
  color: string
  size: number // hệ số kích thước
  speed: number // m/s khi đuổi
  range: number // tầm đánh (m); > 3 = đánh xa
  windup: number // thời gian báo đòn (giây, đòn mạnh ≥ 0.6)
}

const M = (d: MonsterDef) => d
export const MONSTER_LIST: MonsterDef[] = [
  M({ id: 'slime', name: 'Green Slime', zone: 1, level: 1, hp: 40, atk: 8, def: 0, xp: 10, mat: 'mat-slime-gel', shape: 'slime', color: '#5fc35a', size: 0.8, speed: 1.6, range: 1.3, windup: 0.6 }),
  M({ id: 'horn-rabbit', name: 'Horned Rabbit', zone: 1, level: 2, hp: 55, atk: 10, def: 1, xp: 14, mat: 'mat-rabbit-horn', shape: 'beast', color: '#d9cbb4', size: 0.6, speed: 3.2, range: 1.3, windup: 0.6 }),
  M({ id: 'field-wolf', name: 'Meadow Wolf', zone: 1, level: 4, hp: 95, atk: 15, def: 4, xp: 24, mat: 'mat-wolf-pelt', shape: 'beast', color: '#7a7064', size: 1, speed: 3.6, range: 1.6, windup: 0.6 }),
  M({ id: 'slime-king', name: 'Slime King', zone: 1, level: 6, hp: 600, atk: 22, def: 8, xp: 150, boss: true, mat: 'mat-slime-crown', shape: 'slime', color: '#3fa63a', size: 2.6, speed: 2.0, range: 2.6, windup: 0.9 }),
  M({ id: 'goblin-scout', name: 'Goblin Scout', zone: 2, level: 5, hp: 110, atk: 17, def: 5, xp: 30, mat: 'mat-goblin-ear', shape: 'humanoid', color: '#6f9a3a', size: 0.8, speed: 3.2, range: 7, windup: 0.6 }),
  M({ id: 'forest-spider', name: 'Forest Spider', zone: 2, level: 7, hp: 160, atk: 22, def: 8, xp: 42, mat: 'mat-spider-silk', shape: 'spider', color: '#3a3030', size: 1, speed: 3.4, range: 1.6, windup: 0.6 }),
  M({ id: 'goblin-warrior', name: 'Goblin Warrior', zone: 2, level: 10, hp: 270, atk: 34, def: 15, xp: 70, mat: 'mat-war-badge', shape: 'humanoid', color: '#55802e', size: 1.05, speed: 2.8, range: 1.8, windup: 0.7 }),
  M({ id: 'goblin-chief', name: 'Goblin Chieftain', zone: 2, level: 12, hp: 1700, atk: 48, def: 20, xp: 500, boss: true, mat: 'mat-chief-totem', shape: 'humanoid', color: '#4a6e26', size: 1.8, speed: 3.0, range: 2.4, windup: 0.8 }),
  M({ id: 'cave-bat', name: 'Cave Bat', zone: 3, level: 10, hp: 200, atk: 28, def: 8, xp: 62, mat: 'mat-bat-wing', shape: 'flyer', color: '#4a3a4a', size: 0.8, speed: 4.0, range: 1.5, windup: 0.6 }),
  M({ id: 'bone-miner', name: 'Bone Miner', zone: 3, level: 13, hp: 370, atk: 43, def: 18, xp: 92, mat: 'mat-bone-shard', shape: 'humanoid', color: '#e6e0cf', size: 1, speed: 2.6, range: 1.8, windup: 0.7 }),
  M({ id: 'stoneman', name: 'Stoneling', zone: 3, level: 16, hp: 620, atk: 58, def: 35, xp: 125, mat: 'mat-stone-heart', shape: 'golem', color: '#8a8580', size: 1.2, speed: 2.0, range: 1.9, windup: 0.8 }),
  M({ id: 'golem', name: 'Ancient Stone Golem', zone: 3, level: 17, hp: 3200, atk: 72, def: 40, xp: 900, boss: true, mat: 'mat-golem-core', shape: 'golem', color: '#77736b', size: 2.6, speed: 2.4, range: 2.8, windup: 1.0 }),
  M({ id: 'poison-frog', name: 'Venom Frog', zone: 4, level: 16, hp: 460, atk: 54, def: 20, xp: 118, mat: 'mat-frog-venom', shape: 'slime', color: '#8a3fa0', size: 0.9, speed: 3.0, range: 6, windup: 0.6 }),
  M({ id: 'phantom', name: 'Marsh Phantom', zone: 4, level: 19, hp: 580, atk: 68, def: 22, xp: 150, mat: 'mat-ectoplasm', shape: 'ghost', color: '#bfe3e0', size: 1, speed: 3.2, range: 1.8, windup: 0.6 }),
  M({ id: 'hollow-knight', name: 'Hollow Knight', zone: 4, level: 21, hp: 760, atk: 80, def: 40, xp: 175, mat: 'mat-hollow-plate', shape: 'humanoid', color: '#55606a', size: 1.15, speed: 2.8, range: 2.0, windup: 0.8 }),
  M({ id: 'swamp-witch', name: 'Swamp Witch', zone: 4, level: 22, hp: 5000, atk: 100, def: 35, xp: 1500, boss: true, mat: 'mat-witch-eye', shape: 'ghost', color: '#5a8a4a', size: 1.9, speed: 2.6, range: 9, windup: 0.9 }),
  M({ id: 'fire-salamander', name: 'Fire Salamander', zone: 5, level: 22, hp: 740, atk: 82, def: 32, xp: 180, mat: 'mat-salamander-scale', shape: 'beast', color: '#d8542a', size: 1.1, speed: 3.4, range: 6, windup: 0.6 }),
  M({ id: 'horned-demon', name: 'Horned Demon', zone: 5, level: 25, hp: 950, atk: 98, def: 38, xp: 215, mat: 'mat-demon-horn', shape: 'humanoid', color: '#8a2a2a', size: 1.25, speed: 3.2, range: 2.0, windup: 0.7 }),
  M({ id: 'lava-warden', name: 'Lava Warden', zone: 5, level: 28, hp: 1300, atk: 115, def: 50, xp: 255, mat: 'mat-magma-heart', shape: 'golem', color: '#4a2a22', size: 1.5, speed: 2.4, range: 2.2, windup: 0.9 }),
  M({ id: 'abyss-dragon', name: 'Abyss Dragon', zone: 5, level: 30, hp: 14000, atk: 150, def: 60, xp: 4000, boss: true, mat: 'mat-abyss-scale', shape: 'dragon', color: '#2a1a2e', size: 3.2, speed: 3.0, range: 4, windup: 1.0 }),
]
export const MONSTERS: Record<string, MonsterDef> = Object.fromEntries(MONSTER_LIST.map((m) => [m.id, m]))
export const zoneMonsters = (zone: number) => MONSTER_LIST.filter((m) => m.zone === zone && !m.boss).map((m) => m.id)
export const zoneBoss = (zone: number) => MONSTER_LIST.find((m) => m.zone === zone && m.boss)!.id

/** Quái tinh anh: HP ×2.5, ATK ×1.3, XP ×3 */
export const ELITE = { hp: 2.5, atk: 1.3, xp: 3 }
/** Bỏ đuổi khi rời chỗ sinh quá xa */
export const LEASH = 25
export const RESPAWN_SECONDS = 60
