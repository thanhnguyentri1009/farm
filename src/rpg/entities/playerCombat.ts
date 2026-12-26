import { MONSTERS } from '../data/monsters'
import { BASIC, DODGE, FLURRY_SLOW, GLIDES, MELEE, POISON, SHOTS, SKILLS, SKILL_DAMAGE, SKILL_KEYS, WEAPON_DAMAGE, WIND_SPEED, type Skill } from '../data/skills'
import { CLASSES } from '../data/classes'
import { attackPower, handMode, weaponKind } from '../systems/combat'
import { itemDef } from '../data/items'
import { strikeOre } from '../world/gather'
import { endlessVitals } from '../systems/perks'
import { playerStats } from '../systems/stats'
import { useRpg } from '../systems/rpgStore'
import { WEAPON_HAND, clone } from '../systems/state'
import { drawFromHand, holdHand } from '../systems/character'
import { sfx } from '../core/audio'
import { addNum, addShot, battle, explode, hitMob, nearestMob } from './battle'
import { player } from './playerState'
import { playerFx } from './playerFx'
import { blinkFx, castFx, flurryFx, glideFx } from './skillFx'
import { findBlink } from './blink'
import { breakStealth, resetStealth, vanish } from './stealth'
import { blockDef, guardInput, guarding, raiseShield, reduceFactor, resetGuard, stepGuard, taunt } from './guard'
import { runtime } from '../world/runtime'
import { BOW_DRAW } from '../../shared/character/rig/clips'

/*
 * Đòn đánh, kỹ năng, lăn né, đỡ của người chơi. Gọi từ bước mô phỏng cố định của RpgPlayer.
 */

/** Lệnh từ bàn phím / chuột / nút cảm ứng, tiêu thụ ở bước kế tiếp */
/** `held` = đang giữ nút đánh (cung: giữ dây căng, thả ra mới bắn) */
export const combatInput = { attack: false, held: false, block: false, dodge: false, skill: -1 }

export const pc = {
  attackT: 0,
  combo: 0,
  comboT: 0,
  dodgeT: 0,
  iframes: 0,
  dodgeX: 0,
  dodgeZ: 1,
  cds: [0, 0, 0, 0],
  guardUntil: 0,
  windUntil: 0,
  /** hoạt ảnh vung vũ khí 0..1 (view đọc) */
  swing: 0,
  mpRegen: 0,
  /** cung: giây còn lại tới lúc buông dây (mũi tên chỉ bay ra khi đó), 0 = không kéo */
  drawT: 0,
  /** bắn khi buông dây (nhắm lại theo vị trí mới của mục tiêu) */
  release: null as (() => void) | null,
  /** đòn thường của cung: còn giữ nút thì giữ dây căng ở tư thế kéo, chưa buông */
  holding: false,
  /** số lần trúng đòn đã thấy: trúng đòn giữa lúc kéo thì mất phát bắn (hoạt ảnh bị ngắt) */
  hitSeen: 0,
  /** đang lướt (chuột phải): không lăn, không miễn sát thương */
  gliding: false,
  /** chuỗi nhát đang tung: số nhát còn lại, đếm tới nhát kế */
  flurry: null as Extract<Skill['effect'], { type: 'flurry' }> | null,
  flurryLeft: 0,
  flurryT: 0,
}

battle.invulnerable = () => pc.iframes > 0

const near = (range: number) => nearestMob(player.x, player.z, range)

type Mob = (typeof battle.mobs)[number]

/** Kéo cung: xếp lệnh bắn tới đúng lúc buông dây trong hoạt ảnh attack_bow */
function drawBow(fire: () => void, holdable = false) {
  pc.release = fire
  pc.drawT = BOW_DRAW.release
  pc.hitSeen = playerFx.hit
  pc.holding = holdable
}

/** Thời gian từ tư thế giữ dây căng tới lúc buông (khớp hoạt ảnh tiếp tục chạy từ BOW_DRAW.hold) */
const HOLD_LEFT = BOW_DRAW.release - BOW_DRAW.hold

/** Hướng bắn lúc buông: tới mục tiêu nếu còn sống (đã di chuyển trong lúc kéo), không thì theo hướng nhìn */
function aimAt(m: Mob | null): number {
  if (m && m.state !== 'dead') player.facing = Math.atan2(m.x - player.x, m.z - player.z)
  return player.facing
}

/** Mũi tên rời cung: trước ngực, cao ngang tay cầm cung */
function arrowFrom(angle: number, speed: number, range: number, o: Parameters<typeof addShot>[7]) {
  const fx = Math.sin(angle)
  const fz = Math.cos(angle)
  addShot(player.x + fx * 0.45, player.z + fz * 0.45, fx, fz, speed, range, true, { ...o, kind: 1, y: 1.38 })
}

/** Quay mặt về quái gần nhất trong tầm (tự nhắm nhẹ) */
function faceTarget(range: number) {
  const m = near(range)
  if (m) player.facing = Math.atan2(m.x - player.x, m.z - player.z)
  return m
}

function spendMp(cost: number) {
  if (endlessVitals()) return true
  const st = useRpg.getState()
  if (st.game.mp < cost) {
    st.notify('Not enough MP', true)
    return false
  }
  const g = clone(st.game)
  g.mp -= cost
  st.setGame(g)
  return true
}

/** Nhịp gõ cuốc (giây giữa hai nhát) */
const MINE_INTERVAL = 0.45

/** Hai tay đang trống mà bấm đánh / đỡ / kỹ năng: rút vũ khí ra luôn, khỏi phải bấm thêm */
function drawWeapon() {
  const st = useRpg.getState()
  if (handMode(st.game) === 'empty') st.act((g) => holdHand(g, WEAPON_HAND), { quiet: true })
}

/**
 * Tay đang cầm thứ không phải vũ khí: cuốc thì gõ mỏ gần nhất, còn lại báo phải đổi sang vũ khí.
 * Trả về true nếu đã xử lý (không đánh / không dùng kỹ năng).
 */
function nonWeaponHand(skill: boolean) {
  drawWeapon()
  const st = useRpg.getState()
  const g = st.game
  const mode = handMode(g)
  if (mode === 'weapon') return false
  const name = itemDef(g.hand[g.held]!).name
  if (mode === 'pick' && !skill) {
    const o = runtime.current.oreNear?.(player.x, player.z, player.facing)
    if (!o) {
      st.notify(`No rock to mine here. Draw your weapon (T) to fight.`, true)
      return true
    }
    player.facing = Math.atan2(o.x - player.x, o.z - player.z)
    if (strikeOre(o)) {
      pc.attackT = MINE_INTERVAL / (1 + playerStats(g).aspd / 100)
      pc.swing = 1
      playerFx.attack++
    }
    return true
  }
  // save cũ có thể đang cầm sẵn một vũ khí chưa trang bị: trang bị rồi đánh luôn
  if (itemDef(g.hand[g.held]!).weapon) return !st.act((x) => drawFromHand(x, x.held)).ok
  st.notify(`You are holding ${name}. Draw your weapon (T) to fight.`, true)
  sfx('error')
  return true
}

function basicAttack() {
  if (nonWeaponHand(false)) return
  breakStealth(true)
  const game = useRpg.getState().game
  const kind = weaponKind(game)
  const st = playerStats(game)
  const atk = attackPower(game)
  const speed = 1 + st.aspd / 100
  if (!kind) {
    const b = BASIC.fist
    faceTarget(2.5)
    for (const m of battle.mobs) {
      if (m.state === 'dead') continue
      const dx = m.x - player.x
      const dz = m.z - player.z
      const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - player.facing), Math.cos(Math.atan2(dx, dz) - player.facing)))
      if (Math.hypot(dx, dz) < b.range + 0.4 * MONSTERS[m.id].size && diff < b.arc / 2) hitMob(m, atk, b.mult, st.crit)
    }
    pc.attackT = b.interval / speed
    sfx('swing')
  } else if (MELEE[kind]) {
    // cận chiến theo chuỗi: kiếm, song dao, chùy (số nhát, hệ số, nhịp trong MELEE)
    const b = MELEE[kind]!
    if (pc.comboT <= 0 || pc.combo >= b.combo.length) pc.combo = 0
    const mult = b.combo[pc.combo]
    faceTarget(b.range + 1.4)
    for (const m of battle.mobs) {
      if (m.state === 'dead') continue
      const dx = m.x - player.x
      const dz = m.z - player.z
      const d = Math.hypot(dx, dz)
      const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - player.facing), Math.cos(Math.atan2(dx, dz) - player.facing)))
      if (d < b.range + 0.4 * MONSTERS[m.id].size && diff < b.arc / 2) hitMob(m, atk, mult, st.crit)
    }
    pc.combo = (pc.combo + 1) % b.combo.length
    pc.comboT = b.comboWindow
    pc.attackT = b.interval / speed
    sfx('swing')
  } else {
    const b = kind === 'bow' ? BASIC.bow : (SHOTS[kind] ?? BASIC.staff)
    const aimBonus = combatInput.block ? 1.25 : 1 // chuột phải với cung / vũ khí phép: ngắm, đòn mạnh hơn
    const m = faceTarget(b.range)
    if (kind === 'bow') {
      // mũi tên bay ra lúc buông dây, không phải lúc bấm; chưa buông thì chưa kéo phát mới
      // giữ nút: dây căng chờ, thả nút mới buông (bấm nhanh rồi thả thì bắn ngay khi kéo xong)
      drawBow(() => {
        arrowFrom(aimAt(near(b.range) ?? m), b.speed, b.range, { mult: b.mult * aimBonus })
        sfx('shoot')
      }, true)
      pc.attackT = Math.max(b.interval / speed, BOW_DRAW.release + 0.05)
    } else {
      const dx = m ? m.x - player.x : Math.sin(player.facing)
      const dz = m ? m.z - player.z : Math.cos(player.facing)
      addShot(player.x, player.z, dx, dz, b.speed, b.range, true, { mult: b.mult * aimBonus, kind: SHOTS[kind]?.fx ?? 2 })
      pc.attackT = b.interval / speed
      sfx('magic')
    }
  }
  pc.swing = 1
  playerFx.attack++
}

function castSkill(i: number) {
  if (nonWeaponHand(true)) return
  const st = useRpg.getState()
  const game = st.game
  const kind = weaponKind(game)
  const need = CLASSES[game.classId]
  if (!kind) return st.notify(`Equip ${need.weaponNoun} to use skills — buy one at the ${need.weaponShop}`, true)
  const sk: Skill | undefined = SKILLS[kind][i]
  if (!sk) return st.notify(SKILLS[kind].length ? 'No skill in this slot' : 'Skills for this class are coming soon', true)
  if (game.level < sk.level) return st.notify(`${sk.name} unlocks at level ${sk.level}`, true)
  if (pc.cds[i] > 0) return st.notify(`${sk.name}: ${Math.ceil(pc.cds[i])}s`, true)
  // chiêu cần mục tiêu: kiểm tra trước khi trừ MP và tính hồi chiêu
  const blink = sk.effect.type === 'blink' ? findBlink(sk.effect.range) : null
  if (sk.effect.type === 'blink' && !blink) return st.notify(`${sk.name} needs a target within ${sk.effect.range} m`, true)
  if (!spendMp(sk.mp)) return
  breakStealth(true)
  pc.cds[i] = sk.cd
  const ps = playerStats(game)
  const atk = attackPower(game)
  const e = sk.effect
  const type = SKILL_DAMAGE[sk.id]
  const fx = Math.sin(player.facing)
  const fz = Math.cos(player.facing)
  switch (e.type) {
    case 'aoe':
      for (const m of battle.mobs) if (m.state !== 'dead' && Math.hypot(m.x - player.x, m.z - player.z) < e.radius + 0.4 * MONSTERS[m.id].size) hitMob(m, atk, e.mult, ps.crit, { slow: e.slow, type })
      sfx('magic')
      break
    case 'zone': {
      faceTarget(e.ahead + e.radius)
      const cx = player.x + Math.sin(player.facing) * e.ahead
      const cz = player.z + Math.cos(player.facing) * e.ahead
      explode(cx, cz, e.radius, atk, e.mult, ps.crit, 0, type)
      sfx('crit')
      break
    }
    case 'dash': {
      faceTarget(e.dist + 1)
      pc.dodgeX = Math.sin(player.facing)
      pc.dodgeZ = Math.cos(player.facing)
      pc.dodgeT = e.dist / (DODGE.speed * 1.6)
      pc.iframes = pc.dodgeT
      for (const m of battle.mobs) {
        if (m.state === 'dead') continue
        // quái nằm trên đường lao (khoảng cách tới đoạn thẳng)
        const px = m.x - player.x
        const pz = m.z - player.z
        const along = px * pc.dodgeX + pz * pc.dodgeZ
        const side = Math.abs(px * pc.dodgeZ - pz * pc.dodgeX)
        if (along > -0.5 && along < e.dist + 0.5 && side < 1.2) hitMob(m, atk, e.mult, ps.crit, { stun: e.stun })
      }
      sfx('swing')
      break
    }
    case 'buff':
      if (e.buff === 'guard') pc.guardUntil = battle.time + e.seconds
      else pc.windUntil = battle.time + e.seconds
      addNum(player.x, 2.2, player.z, sk.name, '#9fd3ff')
      sfx('magic')
      break
    case 'taunt':
      taunt(e.radius, e.seconds, e.reduce)
      addNum(player.x, 2.2, player.z, sk.name, '#ff8a7a')
      break
    case 'shield':
      raiseShield(e.pct, e.seconds)
      addNum(player.x, 2.2, player.z, sk.name, '#e8f0ff')
      break
    case 'blink': {
      const { mob, x, z } = blink!
      blinkFx(player.x, player.z)
      player.x = x
      player.z = z
      player.facing = Math.atan2(mob.x - x, mob.z - z)
      hitMob(mob, atk, e.mult, ps.crit)
      sfx('swing')
      break
    }
    case 'knives': {
      const m = faceTarget(e.range)
      const base = aimAt(m)
      for (let k = 0; k < e.count; k++) {
        const a = base + (k - (e.count - 1) / 2) * e.spread
        addShot(player.x, player.z, Math.sin(a), Math.cos(a), e.speed, e.range, true, { mult: e.mult, poison: e.poison, kind: 7, type })
      }
      sfx('shoot')
      break
    }
    case 'stealth':
      vanish(e.seconds, e.mult)
      addNum(player.x, 2.2, player.z, sk.name, '#d9b3ff')
      break
    case 'flurry':
      faceTarget(e.radius + 1)
      pc.flurry = e
      pc.flurryLeft = e.hits
      pc.flurryT = 0
      pc.iframes = e.seconds
      break
    case 'heal': {
      // đọc lại store: st.game là bản trước khi trừ MP
      const g = clone(useRpg.getState().game)
      const amount = Math.round(ps.maxHp * e.pct)
      g.hp = Math.min(ps.maxHp, g.hp + amount)
      st.setGame(g)
      addNum(player.x, 2.2, player.z, `+${amount}`, '#7fe07f')
      sfx('magic')
      break
    }
    case 'volley': {
      const m = faceTarget(BASIC.bow.range)
      drawBow(() => {
        const base = aimAt(m)
        for (let k = 0; k < e.count; k++) arrowFrom(base + (k - (e.count - 1) / 2) * e.spread, BASIC.bow.speed, BASIC.bow.range, { mult: e.mult })
        sfx('shoot')
      })
      break
    }
    case 'shot': {
      const m = faceTarget(16)
      if (!e.explode) {
        // mũi tên độc: cũng chờ buông dây
        drawBow(() => {
          arrowFrom(aimAt(m), 18, 16, { mult: e.mult, poison: e.poison ? POISON.perSecond : 0, slow: e.slow, type })
          sfx('shoot')
        })
        break
      }
      addShot(player.x, player.z, m ? m.x - player.x : fx, m ? m.z - player.z : fz, 18, 16, true, { mult: e.mult, poison: e.poison ? POISON.perSecond : 0, explode: e.explode, slow: e.slow, kind: 4, type })
      sfx('magic')
      break
    }
  }
  // sau switch: hướng nhìn đã xoay về mục tiêu
  castFx(sk, player.x, player.z, player.facing)
  if (sk.id === 'moon' || sk.id === 'rain' || sk.id === 'storm' || sk.id === 'quake') battle.shake = Math.max(battle.shake, 0.3)
  pc.swing = 1
  if (e.type !== 'heal' && e.type !== 'buff' && e.type !== 'taunt' && e.type !== 'shield' && e.type !== 'stealth') playerFx.attack++
  else playerFx.interact++
}

/** Lướt theo hướng đang đi (đứng yên thì theo hướng nhìn): vòng ra sau lưng quái, vẫn trúng đòn như thường */
function glide(stamina: { value: number }, moveX: number, moveZ: number, def: { dist: number; cost: number }) {
  if (stamina.value < def.cost) return useRpg.getState().notify('Not enough stamina', true)
  stamina.value -= def.cost
  const l = Math.hypot(moveX, moveZ)
  pc.dodgeX = l > 0.1 ? moveX / l : Math.sin(player.facing)
  pc.dodgeZ = l > 0.1 ? moveZ / l : Math.cos(player.facing)
  pc.dodgeT = def.dist / DODGE.speed
  pc.gliding = true
  glideFx(player.x, player.z, pc.dodgeX, pc.dodgeZ)
  sfx('swing')
}

/** Chuỗi nhát của Death Blossom: chia đều trong `seconds`, mỗi nhát trúng mọi quái quanh mình */
function stepFlurry(dt: number) {
  const f = pc.flurry
  if (!f || (pc.flurryT -= dt) > 0) return
  pc.flurryT += f.seconds / f.hits
  const g = useRpg.getState().game
  const atk = attackPower(g)
  const { crit } = playerStats(g)
  for (const m of battle.mobs) if (m.state !== 'dead' && Math.hypot(m.x - player.x, m.z - player.z) < f.radius + 0.4 * MONSTERS[m.id].size) hitMob(m, atk, f.mult, crit)
  const i = f.hits - pc.flurryLeft
  flurryFx(player.x, player.z, player.facing, f.radius, i)
  // hoạt ảnh vung dao dài hơn nhịp nhát: phát lại mỗi 3 nhát để thấy đủ cú chém
  if (i > 0 && i % 3 === 0) playerFx.attack++
  sfx('swing')
  if (--pc.flurryLeft <= 0) pc.flurry = null
}

/** Một bước: hồi chiêu, xử lý lệnh; trả về hệ số tốc độ di chuyển (0 = đang lăn, dùng dodge vector) */
export function stepPlayerCombat(dt: number, stamina: { value: number }, moveX: number, moveZ: number): number {
  for (let i = 0; i < 4; i++) pc.cds[i] = Math.max(0, pc.cds[i] - dt)
  pc.attackT = Math.max(0, pc.attackT - dt)
  pc.comboT = Math.max(0, pc.comboT - dt)
  pc.iframes = Math.max(0, pc.iframes - dt)
  pc.swing = Math.max(0, pc.swing - dt * 4)
  stepFlurry(dt)
  if (combatInput.block && runtime.current.combat) drawWeapon()
  const kind = weaponKind(useRpg.getState().game)
  battle.hitType = kind ? WEAPON_DAMAGE[kind] : 'crush'
  const glideDef = kind ? GLIDES[kind] : undefined
  if (glideDef && combatInput.block) {
    combatInput.block = false // mỗi lần bấm lướt một lần; giữ nút không đi chậm
    if (runtime.current.combat && pc.dodgeT <= 0 && !pc.flurry) glide(stamina, moveX, moveZ, glideDef)
  }
  guardInput.block = combatInput.block
  guardInput.stamina = stamina
  stepGuard()
  if (pc.release) {
    if (playerFx.hit !== pc.hitSeen || pc.dodgeT > 0) {
      // trúng đòn / lăn giữa lúc kéo: hoạt ảnh bị ngắt nên không có mũi tên; cho kéo lại ngay
      pc.release = null
      pc.drawT = 0
      pc.attackT = 0
      pc.holding = false
    } else if (pc.holding && combatInput.held) {
      // đang giữ: kéo tới tư thế căng dây rồi đứng đó, không buông
      pc.drawT = Math.max(HOLD_LEFT, pc.drawT - dt)
    } else {
      pc.holding = false
      if ((pc.drawT -= dt) <= 0) {
        const fire = pc.release
        pc.release = null
        fire()
        // giữ lâu thì hồi đòn đã hết từ lâu: chừa một nhịp ngắn trước phát kế
        pc.attackT = Math.max(pc.attackT, 0.15)
      }
    }
  }
  // hồi MP chậm theo thời gian
  pc.mpRegen += dt
  if (pc.mpRegen >= 2) {
    pc.mpRegen = 0
    const st = useRpg.getState()
    const { maxHp, maxMp: max } = playerStats(st.game)
    if (endlessVitals()) {
      // bù cả phần thiếu từ trước (bản lưu cũ, vừa lên cấp hoặc đổi đồ)
      if (st.game.hp < maxHp || st.game.mp < max) st.setGame({ ...clone(st.game), hp: maxHp, mp: max })
    } else if (st.game.mp < max) {
      const g = clone(st.game)
      g.mp = Math.min(max, g.mp + 1)
      st.setGame(g)
    }
  }
  if (combatInput.dodge) {
    combatInput.dodge = false
    if (pc.flurry) {
      // đang tung chuỗi nhát: đã miễn sát thương, không lăn
    } else if (pc.dodgeT <= 0 && stamina.value >= DODGE.cost) {
      stamina.value -= DODGE.cost
      const l = Math.hypot(moveX, moveZ)
      pc.dodgeX = l > 0.1 ? moveX / l : Math.sin(player.facing)
      pc.dodgeZ = l > 0.1 ? moveZ / l : Math.cos(player.facing)
      pc.dodgeT = DODGE.time
      pc.iframes = DODGE.iframes
      sfx('swing')
    } else if (stamina.value < DODGE.cost) useRpg.getState().notify('Not enough stamina', true)
  }
  if (combatInput.attack) {
    combatInput.attack = false
    if (pc.attackT <= 0 && pc.dodgeT <= 0 && !pc.release && !pc.flurry) basicAttack()
  }
  if (combatInput.skill >= 0) {
    const i = combatInput.skill
    combatInput.skill = -1
    if (pc.dodgeT <= 0 && !pc.release && !pc.flurry) castSkill(i)
  }
  if (pc.dodgeT > 0) {
    pc.dodgeT -= dt
    return 0
  }
  pc.gliding = false
  const wind = pc.windUntil > battle.time ? 1 + WIND_SPEED : 1
  if (pc.flurry) return FLURRY_SLOW * wind
  // giữ dây cung căng: bước chậm lại
  if (pc.holding && pc.release && pc.drawT <= HOLD_LEFT) return 0.6 * wind
  // thị trấn không có đỡ / ngắm: giữ chuột phải không làm đi chậm
  if (!combatInput.block || !runtime.current.combat) return wind
  // vũ khí đỡ được: chậm theo BLOCKS (vỡ thế thì đi bình thường); cung / vũ khí phép: ngắm, chậm một nửa
  const def = blockDef()
  return (def ? (guarding() ? def.slow : 1) : 0.5) * wind
}

/** Giảm sát thương nhận vào do Hộ Thể (kiếm) và Khiêu Khích (chùy) */
export const guardFactor = () => (pc.guardUntil > battle.time ? 0.7 : 1) * reduceFactor()

export function resetPlayerCombat() {
  Object.assign(pc, { attackT: 0, combo: 0, comboT: 0, dodgeT: 0, iframes: 0, guardUntil: 0, windUntil: 0, swing: 0, drawT: 0, release: null, holding: false, gliding: false, flurry: null, flurryLeft: 0, flurryT: 0 })
  pc.cds.fill(0)
  resetGuard()
  resetStealth()
  combatInput.attack = combatInput.held = combatInput.dodge = combatInput.block = false
  combatInput.skill = -1
}

/** Phím chiến đấu: Z X C V kỹ năng (mọi nơi, kể cả thị trấn), Space lăn né (chỉ nơi có quái) */
export function combatKey(e: KeyboardEvent) {
  // xét e.code (vị trí phím, đúng cả khi bàn phím khác kiểu); bộ gõ tiếng Việt có thể gửi phím không kèm code nên xét thêm e.key
  let i = SKILL_KEYS.findIndex((k) => e.code === `Key${k}`)
  if (i < 0 && !e.code) i = SKILL_KEYS.findIndex((k) => e.key.toUpperCase() === k)
  if (i >= 0) {
    combatInput.skill = i
    return
  }
  if (!runtime.current.combat) return
  if (e.code === 'Space') {
    e.preventDefault()
    combatInput.dodge = true
  }
}

