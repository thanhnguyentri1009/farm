import { MONSTERS } from '../data/monsters'
import { BASIC, DODGE, SKILLS, WIND_SPEED, type Skill } from '../data/skills'
import { attackPower, weaponKind } from '../systems/combat'
import { endlessVitals } from '../systems/perks'
import { playerStats } from '../systems/stats'
import { useRpg } from '../systems/rpgStore'
import { clone } from '../systems/state'
import { sfx } from '../core/audio'
import { addNum, addShot, battle, explode, hitMob, nearestMob } from './battle'
import { player } from './playerState'
import { playerFx } from './playerFx'
import { castFx } from './skillFx'
import { runtime } from '../world/runtime'

/*
 * Đòn đánh, kỹ năng, lăn né, đỡ của người chơi. Gọi từ bước mô phỏng cố định của RpgPlayer.
 */

/** Lệnh từ bàn phím / chuột / nút cảm ứng, tiêu thụ ở bước kế tiếp */
export const combatInput = { attack: false, block: false, dodge: false, skill: -1 }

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
}

battle.invulnerable = () => pc.iframes > 0
battle.blocking = () => combatInput.block && weaponKind(useRpg.getState().game) === 'sword'

const near = (range: number) => nearestMob(player.x, player.z, range)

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

function basicAttack() {
  const game = useRpg.getState().game
  const kind = weaponKind(game)
  const st = playerStats(game)
  const atk = attackPower(game)
  const speed = 1 + st.aspd / 100
  if (kind === 'sword') {
    const b = BASIC.sword
    if (pc.comboT <= 0) pc.combo = 0
    const mult = b.combo[pc.combo]
    faceTarget(3.5)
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
    const b = kind === 'bow' ? BASIC.bow : BASIC.staff
    const aimBonus = combatInput.block ? 1.25 : 1 // chuột phải với cung / gậy: ngắm, đòn mạnh hơn
    const m = faceTarget(b.range)
    const dx = m ? m.x - player.x : Math.sin(player.facing)
    const dz = m ? m.z - player.z : Math.cos(player.facing)
    addShot(player.x, player.z, dx, dz, b.speed, b.range, true, { mult: b.mult * aimBonus, kind: kind === 'bow' ? 1 : 2 })
    pc.attackT = b.interval / speed
    sfx(kind === 'bow' ? 'shoot' : 'magic')
  }
  pc.swing = 1
  playerFx.attack++
}

function castSkill(i: number) {
  const st = useRpg.getState()
  const game = st.game
  const kind = weaponKind(game)
  const sk: Skill | undefined = SKILLS[kind][i]
  if (!sk) return
  if (game.level < sk.level) return st.notify(`${sk.name} unlocks at level ${sk.level}`, true)
  if (pc.cds[i] > 0) return st.notify(`${sk.name}: ${Math.ceil(pc.cds[i])}s`, true)
  if (!spendMp(sk.mp)) return
  pc.cds[i] = sk.cd
  const ps = playerStats(game)
  const atk = attackPower(game)
  const e = sk.effect
  const fx = Math.sin(player.facing)
  const fz = Math.cos(player.facing)
  switch (e.type) {
    case 'aoe':
      for (const m of battle.mobs) if (m.state !== 'dead' && Math.hypot(m.x - player.x, m.z - player.z) < e.radius + 0.4 * MONSTERS[m.id].size) hitMob(m, atk, e.mult, ps.crit, { slow: e.slow })
      sfx('magic')
      break
    case 'zone': {
      faceTarget(e.ahead + e.radius)
      const cx = player.x + Math.sin(player.facing) * e.ahead
      const cz = player.z + Math.cos(player.facing) * e.ahead
      explode(cx, cz, e.radius, atk, e.mult, ps.crit)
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
        if (along > -0.5 && along < e.dist + 0.5 && side < 1.2) hitMob(m, atk, e.mult, ps.crit)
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
      const base = m ? Math.atan2(m.x - player.x, m.z - player.z) : Math.atan2(fx, fz)
      for (let k = 0; k < e.count; k++) {
        const a = base + (k - (e.count - 1) / 2) * e.spread
        addShot(player.x, player.z, Math.sin(a), Math.cos(a), BASIC.bow.speed, BASIC.bow.range, true, { mult: e.mult, kind: 1 })
      }
      sfx('shoot')
      break
    }
    case 'shot': {
      const m = faceTarget(16)
      addShot(player.x, player.z, m ? m.x - player.x : fx, m ? m.z - player.z : fz, 18, 16, true, { mult: e.mult, poison: e.poison, explode: e.explode, slow: e.slow, kind: e.explode ? 4 : 1 })
      sfx(e.explode ? 'magic' : 'shoot')
      break
    }
  }
  // sau switch: hướng nhìn đã xoay về mục tiêu
  castFx(sk, player.x, player.z, player.facing)
  if (sk.id === 'moon' || sk.id === 'rain' || sk.id === 'storm') battle.shake = Math.max(battle.shake, 0.3)
  pc.swing = 1
  if (e.type !== 'heal' && e.type !== 'buff') playerFx.attack++
  else playerFx.interact++
}

/** Một bước: hồi chiêu, xử lý lệnh; trả về hệ số tốc độ di chuyển (0 = đang lăn, dùng dodge vector) */
export function stepPlayerCombat(dt: number, stamina: { value: number }, moveX: number, moveZ: number): number {
  for (let i = 0; i < 4; i++) pc.cds[i] = Math.max(0, pc.cds[i] - dt)
  pc.attackT = Math.max(0, pc.attackT - dt)
  pc.comboT = Math.max(0, pc.comboT - dt)
  pc.iframes = Math.max(0, pc.iframes - dt)
  pc.swing = Math.max(0, pc.swing - dt * 4)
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
    if (pc.dodgeT <= 0 && stamina.value >= DODGE.cost) {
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
    if (pc.attackT <= 0 && pc.dodgeT <= 0) basicAttack()
  }
  if (combatInput.skill >= 0) {
    const i = combatInput.skill
    combatInput.skill = -1
    if (pc.dodgeT <= 0) castSkill(i)
  }
  if (pc.dodgeT > 0) {
    pc.dodgeT -= dt
    return 0
  }
  const wind = pc.windUntil > battle.time ? 1 + WIND_SPEED : 1
  // thị trấn không có đỡ / ngắm: giữ chuột phải không làm đi chậm
  return (combatInput.block && runtime.current.combat ? 0.5 : 1) * wind
}

/** Giảm sát thương nhận vào do Hộ Thể */
export const guardFactor = () => (pc.guardUntil > battle.time ? 0.7 : 1)

export function resetPlayerCombat() {
  Object.assign(pc, { attackT: 0, combo: 0, comboT: 0, dodgeT: 0, iframes: 0, guardUntil: 0, windUntil: 0, swing: 0 })
  pc.cds.fill(0)
  combatInput.attack = combatInput.dodge = combatInput.block = false
  combatInput.skill = -1
}

/** Hàng số hoặc numpad; bộ gõ tiếng Việt có thể gửi phím không kèm code nên xét thêm e.key */
const SKILL_KEY = /^(?:Digit|Numpad)([1-4])$/

/** Phím chiến đấu: 1–4 kỹ năng (mọi nơi, kể cả thị trấn), Space lăn né (chỉ nơi có quái) */
export function combatKey(e: KeyboardEvent) {
  const n = SKILL_KEY.exec(e.code)?.[1] ?? (/^[1-4]$/.test(e.key) ? e.key : null)
  if (n) {
    combatInput.skill = Number(n) - 1
    return
  }
  if (!runtime.current.combat) return
  if (e.code === 'Space') {
    e.preventDefault()
    combatInput.dodge = true
  }
}

