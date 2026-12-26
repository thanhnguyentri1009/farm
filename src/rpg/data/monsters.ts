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
  /** chỉ sống trong hầm ngục mới: hình dựng riêng (entities/dungeons/DungeonMobs), không có model xương */
  lair?: boolean
}

const M = (d: MonsterDef) => d
export const MONSTER_LIST: MonsterDef[] = [
  M({ id: 'slime', name: 'Green Slime', zone: 1, level: 1, hp: 40, atk: 8, def: 0, xp: 10, mat: 'mat-slime-gel', shape: 'slime', color: '#5fc35a', size: 0.8, speed: 1.6, range: 1.3, windup: 0.6 }),
  M({ id: 'horn-rabbit', name: 'Horned Rabbit', zone: 1, level: 2, hp: 55, atk: 10, def: 1, xp: 14, mat: 'mat-rabbit-horn', shape: 'beast', color: '#d9cbb4', size: 0.6, speed: 3.2, range: 1.3, windup: 0.6 }),
  M({ id: 'field-wolf', name: 'Meadow Wolf', zone: 1, level: 4, hp: 95, atk: 15, def: 4, xp: 24, mat: 'mat-wolf-pelt', shape: 'beast', color: '#7a7064', size: 1, speed: 3.6, range: 1.6, windup: 0.6 }),
  M({ id: 'slime-king', name: 'Slime King', zone: 1, level: 6, hp: 600, atk: 22, def: 8, xp: 150, boss: true, mat: 'mat-slime-crown', shape: 'slime', color: '#3fa63a', size: 2.6, speed: 2.0, range: 2.6, windup: 0.9 }),
  M({ id: 'goblin-scout', name: 'Goblin Scout', zone: 2, level: 5, hp: 110, atk: 17, def: 5, xp: 30, mat: 'mat-goblin-ear', shape: 'humanoid', color: '#6f9a3a', size: 0.8, speed: 3.2, range: 7, windup: 0.6 }),
  M({ id: 'forest-spider', name: 'Forest Hornet', zone: 2, level: 7, hp: 160, atk: 22, def: 8, xp: 42, mat: 'mat-spider-silk', shape: 'spider', color: '#3a3030', size: 1, speed: 3.4, range: 1.6, windup: 0.6 }),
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
  // ─── Hang Nhầy (zone 0: không lẫn vào bảng quái ngoài trời; chỉ số tính theo cấp tầng ở data/dungeons/rules) ───
  M({ id: 'slimeling', name: 'Slimeling', zone: 0, level: 1, hp: 22, atk: 5, def: 0, xp: 5, mat: 'mat-slime-drop', shape: 'slime', color: '#9be36a', size: 0.5, speed: 2.8, range: 1.2, windup: 0.5, lair: true }),
  M({ id: 'moss-bat', name: 'Moss Bat', zone: 0, level: 2, hp: 38, atk: 13, def: 1, xp: 17, mat: 'mat-moss-wing', shape: 'flyer', color: '#4d5a38', size: 0.7, speed: 4.2, range: 1.5, windup: 0.55, lair: true }),
  M({ id: 'acid-slime', name: 'Acid Slime', zone: 0, level: 3, hp: 54, atk: 13, def: 2, xp: 21, mat: 'mat-acid-core', shape: 'slime', color: '#d6d23a', size: 0.8, speed: 1.9, range: 9, windup: 0.75, lair: true }),
  M({ id: 'stone-slime', name: 'Stone Slime', zone: 0, level: 4, hp: 145, atk: 14, def: 7, xp: 35, mat: 'mat-slime-shell', shape: 'golem', color: '#7d8a78', size: 1.15, speed: 1.6, range: 2, windup: 0.85, lair: true }),
  M({ id: 'twin-red', name: 'Ruby Twin', zone: 0, level: 3, hp: 428, atk: 16, def: 4, xp: 117, boss: true, mat: 'mat-slime-gel', shape: 'slime', color: '#d8443c', size: 1.7, speed: 2.4, range: 2, windup: 0.7, lair: true }),
  M({ id: 'twin-blue', name: 'Sapphire Twin', zone: 0, level: 3, hp: 428, atk: 16, def: 4, xp: 117, boss: true, mat: 'mat-slime-gel', shape: 'slime', color: '#3f7fe0', size: 1.7, speed: 2.2, range: 9, windup: 0.75, lair: true }),
  M({ id: 'cocoon', name: 'Slime Cocoon', zone: 0, level: 4, hp: 128, atk: 0, def: 0, xp: 0, mat: 'mat-slime-drop', shape: 'golem', color: '#8fb86a', size: 1.2, speed: 0, range: 0, windup: 1, lair: true }),
  // ─── Hầm Rễ Mục ───
  M({ id: 'shroom-runner', name: 'Shroom Runner', zone: 0, level: 3, hp: 39, atk: 9, def: 1, xp: 10, mat: 'mat-shroom-cap', shape: 'beast', color: '#c98a4a', size: 0.75, speed: 3.1, range: 1.3, windup: 0.5, lair: true }),
  M({ id: 'bark-beetle', name: 'Bark Beetle', zone: 0, level: 3, hp: 114, atk: 11, def: 5, xp: 27, mat: 'mat-bark-shell', shape: 'golem', color: '#6b4a2c', size: 1.05, speed: 1.7, range: 1.6, windup: 0.8, lair: true }),
  M({ id: 'fang-squirrel', name: 'Fang Squirrel', zone: 0, level: 4, hp: 63, atk: 19, def: 2, xp: 28, mat: 'mat-squirrel-fang', shape: 'beast', color: '#a5562c', size: 0.8, speed: 4.3, range: 1.5, windup: 0.55, lair: true }),
  M({ id: 'hunter-vine', name: 'Hunter Vine', zone: 0, level: 5, hp: 84, atk: 19, def: 4, xp: 32, mat: 'mat-tough-vine', shape: 'beast', color: '#4f7a34', size: 1.1, speed: 0, range: 9, windup: 0.8, lair: true }),
  M({ id: 'rot-spirit', name: 'Rot Spirit', zone: 0, level: 6, hp: 108, atk: 16, def: 5, xp: 47, mat: 'mat-dark-sap', shape: 'ghost', color: '#8a9a5a', size: 0.95, speed: 1.9, range: 9, windup: 0.8, lair: true }),
  M({ id: 'bark-boar', name: 'Barkhide Boar', zone: 0, level: 5, hp: 671, atk: 23, def: 6, xp: 182, boss: true, mat: 'mat-shroom-cap', shape: 'beast', color: '#5a3f28', size: 2.1, speed: 2.6, range: 3, windup: 0.9, lair: true }),
  M({ id: 'rotten-treant', name: 'The Rotting Treant', zone: 0, level: 8, hp: 900, atk: 30, def: 12, xp: 240, boss: true, mat: 'mat-rot-heart', shape: 'golem', color: '#5b4127', size: 2.3, speed: 1.1, range: 5, windup: 0.8, lair: true }),
  M({ id: 'heal-bud', name: 'Healing Bud', zone: 0, level: 8, hp: 72, atk: 0, def: 0, xp: 0, mat: 'mat-dark-sap', shape: 'golem', color: '#d9c45a', size: 1.1, speed: 0, range: 0, windup: 1, lair: true }),
  // Tổ Goblin
  M({ id: 'den-scout', name: 'Goblin Scout', zone: 0, level: 5, hp: 78, atk: 23, def: 3, xp: 35, mat: 'mat-goblin-ear', shape: 'humanoid', color: '#7da043', size: 1.1, speed: 4.2, range: 1.8, windup: 0.5, lair: true }),
  M({ id: 'goblin-slinger', name: 'Goblin Slinger', zone: 0, level: 5, hp: 84, atk: 19, def: 4, xp: 32, mat: 'mat-hide-sling', shape: 'humanoid', color: '#8aa650', size: 1.05, speed: 2.9, range: 10, windup: 0.75, lair: true }),
  M({ id: 'den-warrior', name: 'Goblin Warrior', zone: 0, level: 7, hp: 161, atk: 24, def: 8, xp: 42, mat: 'mat-war-badge', shape: 'humanoid', color: '#5f8a34', size: 1.3, speed: 3.1, range: 2.2, windup: 0.7, lair: true }),
  M({ id: 'goblin-shield', name: 'Ironshield Goblin', zone: 0, level: 7, hp: 258, atk: 22, def: 13, xp: 59, mat: 'mat-shield-scrap', shape: 'humanoid', color: '#56803a', size: 1.35, speed: 2.1, range: 2.1, windup: 0.75, lair: true }),
  M({ id: 'goblin-shaman', name: 'Goblin Shaman', zone: 0, level: 9, hp: 176, atk: 23, def: 8, xp: 73, mat: 'mat-bone-charm', shape: 'humanoid', color: '#7f9a6a', size: 1.15, speed: 2.4, range: 10, windup: 0.8, lair: true }),
  M({ id: 'hook-butcher', name: 'Hooknose the Butcher', zone: 0, level: 8, hp: 1138, atk: 35, def: 11, xp: 293, boss: true, mat: 'mat-goblin-ear', shape: 'humanoid', color: '#7a9a48', size: 2.1, speed: 2.6, range: 3, windup: 0.9, lair: true }),
  M({ id: 'meat-plate', name: 'Meat Platter', zone: 0, level: 8, hp: 60, atk: 0, def: 0, xp: 0, mat: 'mat-goblin-ear', shape: 'humanoid', color: '#a84a3a', size: 1.2, speed: 0, range: 0, windup: 1, lair: true }),
  M({ id: 'goblin-forge', name: 'Scrap Forge', zone: 0, level: 9, hp: 200, atk: 0, def: 0, xp: 0, mat: 'mat-goblin-ear', shape: 'humanoid', color: '#6a5a50', size: 1.6, speed: 0, range: 0, windup: 1, lair: true }),
]
export const MONSTERS: Record<string, MonsterDef> = Object.fromEntries(MONSTER_LIST.map((m) => [m.id, m]))
export const zoneMonsters = (zone: number) => MONSTER_LIST.filter((m) => m.zone === zone && !m.boss).map((m) => m.id)
export const zoneBoss = (zone: number) => MONSTER_LIST.find((m) => m.zone === zone && m.boss)!.id

/** Quái tinh anh: HP ×2.5, ATK ×1.3, XP ×3 */
export const ELITE = { hp: 2.5, atk: 1.3, xp: 3 }
/** Bỏ đuổi khi rời chỗ sinh quá xa */
export const LEASH = 25
export const RESPAWN_SECONDS = 60
