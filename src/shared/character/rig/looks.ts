/*
 * Ngoại hình nhân vật tự dựng: dáng người, da, tóc, mắt, trang phục, bảng màu. Thuần dữ liệu (không import three).
 * Ba class người chơi + các kiểu NPC thị trấn; NPC đổi màu / tóc để đám đông không giống nhau.
 */

export type Build = 'm' | 'f'
export type HairStyle = 'short' | 'swept' | 'ponytail' | 'long' | 'bob' | 'none'
export type Outfit = 'knight' | 'ranger' | 'mage' | 'rogue' | 'villager' | 'smith' | 'merchant' | 'scholar' | 'guard' | 'traveler'
export type Headwear = 'helmet' | 'brim' | 'bandana' | 'circlet' | 'hood' | 'greathelm' | 'wizard' | 'diadem'

export type Palette = {
  /** áo chính */
  main: string
  /** lớp phụ (áo khoác, áo choàng, váy) */
  second: string
  /** viền, chỉ thêu */
  trim: string
  leather: string
  pants: string
  boots: string
  metal: string
}

export type Look = {
  build: Build
  skin: string
  hair: { style: HairStyle; color: string; tip: string }
  eyes: string
  outfit: Outfit
  pal: Palette
  head?: Headwear
  cape?: string
  /** gấu áo choàng (y, m): mặc định 0.55 (dài tới gối); áo choàng ngắn của cung thủ ~1.0 */
  capeLen?: number
  elf?: boolean
  beard?: boolean
}

export type LookId = 'warrior' | 'ranger' | 'mage' | 'assassin' | 'guardian' | 'summoner' | 'healer' | 'guard' | 'armorer' | 'smith' | 'merchant' | 'scholar' | 'elder' | 'matron' | 'traveler' | 'villager' | 'villager2'

const STEEL = '#c9ced6'

export const LOOKS: Record<LookId, Look> = {
  // ─── người chơi ───
  warrior: {
    build: 'm',
    skin: '#e9b896',
    hair: { style: 'swept', color: '#3a2618', tip: '#6b4528' },
    eyes: '#3d7fc4',
    outfit: 'knight',
    pal: { main: '#8e2430', second: '#6d1a24', trim: '#d9b25a', leather: '#5a3a22', pants: '#3b3640', boots: '#4a3020', metal: STEEL },
    cape: '#9c2532',
  },
  ranger: {
    build: 'f',
    skin: '#f1c7a5',
    hair: { style: 'ponytail', color: '#8a3b1c', tip: '#c8682e' },
    eyes: '#3c9a5a',
    outfit: 'ranger',
    pal: { main: '#e9dfc6', second: '#3d5a33', trim: '#c9a35a', leather: '#6e4528', pants: '#3a3330', boots: '#4a3020', metal: '#a8a29a' },
    cape: '#3d5a33',
    capeLen: 1.0,
  },
  mage: {
    build: 'f',
    skin: '#f4d2bb',
    hair: { style: 'long', color: '#d8dcef', tip: '#9fb0e8' },
    eyes: '#8a5ad8',
    outfit: 'mage',
    pal: { main: '#2b3a78', second: '#1d2652', trim: '#e2c06a', leather: '#4a3426', pants: '#20243e', boots: '#2a2236', metal: '#e2c06a' },
    head: 'circlet',
    elf: true,
  },
  // sát thủ: đồ da tối, mũ trùm kéo lên, khăn che nửa mặt (khác cung thủ: tông tối, không áo choàng, mũ trùm đội lên)
  assassin: {
    build: 'm',
    skin: '#e2b08e',
    hair: { style: 'none', color: '#1c1618', tip: '#2e2428' },
    eyes: '#c24a6a',
    outfit: 'rogue',
    pal: { main: '#2c2630', second: '#8a3f5c', trim: '#a9a2a8', leather: '#231b1f', pants: '#221d24', boots: '#1d1719', metal: '#9aa0a8' },
    head: 'hood',
  },
  // hộ vệ: giáp tấm xanh thép, mũ trụ kín mặt, không áo choàng (khác kiếm sĩ: mặt bị che, giáp đầy đủ, khiên tháp)
  guardian: {
    build: 'm',
    skin: '#d9a684',
    hair: { style: 'none', color: '#3a2a1e', tip: '#5a4030' },
    eyes: '#3d6a9a',
    outfit: 'knight',
    pal: { main: '#4f7599', second: '#2f4c6a', trim: '#d8c27a', leather: '#3e2c1e', pants: '#2c3440', boots: '#2a2620', metal: '#aebfd0' },
    head: 'greathelm',
  },
  // triệu hồi sư: áo choàng tím sẫm, mũ phù thủy nhọn (khác pháp sư: nam, tím đen, đội mũ, cầm sách)
  summoner: {
    build: 'm',
    skin: '#e8c0a0',
    hair: { style: 'short', color: '#2a2030', tip: '#5a3a7a' },
    eyes: '#a070e0',
    outfit: 'mage',
    pal: { main: '#3a2652', second: '#24173a', trim: '#a88ae0', leather: '#2e2236', pants: '#1e1828', boots: '#1e1626', metal: '#c0aef0' },
    head: 'wizard',
  },
  // tư tế: áo trắng viền vàng, không đội mũ, trâm vàng (khác pháp sư: trắng vàng, tóc vàng, thánh trượng mặt trời)
  healer: {
    build: 'f',
    skin: '#f6d6c0',
    hair: { style: 'long', color: '#e6c470', tip: '#f6e2a8' },
    eyes: '#4a8ad0',
    outfit: 'mage',
    pal: { main: '#f3eee2', second: '#e7dcc0', trim: '#d3ae4a', leather: '#8a6a40', pants: '#e0d6c0', boots: '#c8b48a', metal: '#d3ae4a' },
    head: 'diadem',
  },
  // ─── NPC ───
  guard: {
    build: 'm',
    skin: '#d9a07c',
    hair: { style: 'short', color: '#1e1a18', tip: '#3a302a' },
    eyes: '#5a4030',
    outfit: 'guard',
    pal: { main: '#2f4f7a', second: '#24406a', trim: '#e0c070', leather: '#4e3420', pants: '#2e2c30', boots: '#2e2218', metal: STEEL },
    head: 'helmet',
  },
  armorer: {
    build: 'f',
    skin: '#d9a07c',
    hair: { style: 'bob', color: '#a8703a', tip: '#c89058' },
    eyes: '#5a4030',
    outfit: 'guard',
    pal: { main: '#2f4f7a', second: '#24406a', trim: '#e0c070', leather: '#4e3420', pants: '#2e2c30', boots: '#2e2218', metal: STEEL },
  },
  smith: {
    build: 'm',
    skin: '#c98d68',
    hair: { style: 'short', color: '#2a1a12', tip: '#4a2e1e' },
    eyes: '#5a3a20',
    outfit: 'smith',
    pal: { main: '#8a7a64', second: '#5a3c26', trim: '#8a6a3a', leather: '#5a3c26', pants: '#3e3832', boots: '#2e2218', metal: '#8a8a8a' },
    head: 'bandana',
    beard: true,
  },
  merchant: {
    build: 'f',
    skin: '#eab995',
    hair: { style: 'bob', color: '#5a3420', tip: '#8a5634' },
    eyes: '#7a4a2a',
    outfit: 'merchant',
    pal: { main: '#e8dcc0', second: '#7a3e52', trim: '#d8b060', leather: '#6a4628', pants: '#5a4a6a', boots: '#4a3020', metal: '#c0a060' },
  },
  scholar: {
    build: 'm',
    skin: '#f0caa8',
    hair: { style: 'short', color: '#b8b4ae', tip: '#e0dcd6' },
    eyes: '#4a6a8a',
    outfit: 'scholar',
    pal: { main: '#5a2e5e', second: '#3e1e44', trim: '#d6b25e', leather: '#4a3426', pants: '#2e2632', boots: '#2a2028', metal: '#d6b25e' },
    beard: true,
  },
  elder: {
    build: 'f',
    skin: '#f0caa8',
    hair: { style: 'bob', color: '#b8b4ae', tip: '#e0dcd6' },
    eyes: '#4a6a8a',
    outfit: 'scholar',
    pal: { main: '#50623e', second: '#3c4a30', trim: '#d6b25e', leather: '#4a3426', pants: '#2e2632', boots: '#2a2028', metal: '#d6b25e' },
  },
  matron: {
    build: 'f',
    skin: '#eab995',
    hair: { style: 'bob', color: '#5a3420', tip: '#8a5634' },
    eyes: '#7a4a2a',
    outfit: 'merchant',
    pal: { main: '#e8dcc0', second: '#2f6a68', trim: '#d8b060', leather: '#6a4628', pants: '#5a4a6a', boots: '#4a3020', metal: '#c0a060' },
  },
  traveler: {
    build: 'm',
    skin: '#e2a982',
    hair: { style: 'short', color: '#4a3224', tip: '#6a4a34' },
    eyes: '#5a6a3a',
    outfit: 'traveler',
    pal: { main: '#9a8466', second: '#5e4e3a', trim: '#b89a60', leather: '#6a4a2e', pants: '#4e4436', boots: '#3a2a1c', metal: '#a09a90' },
    head: 'brim',
  },
  villager: {
    build: 'f',
    skin: '#f0c4a0',
    hair: { style: 'ponytail', color: '#c8963e', tip: '#e8c070' },
    eyes: '#3a7aa8',
    outfit: 'villager',
    pal: { main: '#e6e0d0', second: '#4a7a8a', trim: '#c9a35a', leather: '#6a4628', pants: '#4a5a6a', boots: '#4a3020', metal: '#a0a0a0' },
  },
  villager2: {
    build: 'm',
    skin: '#b8805e',
    hair: { style: 'swept', color: '#1a1410', tip: '#3a2a20' },
    eyes: '#4a3020',
    outfit: 'villager',
    pal: { main: '#c8b890', second: '#7a5a3a', trim: '#a88a50', leather: '#5a3c22', pants: '#3e4a3a', boots: '#3a2818', metal: '#a0a0a0' },
  },
}
