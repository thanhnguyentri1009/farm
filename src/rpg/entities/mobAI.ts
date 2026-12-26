import { resolveCollisions } from '../../shared/engine/colliders'
import { MONSTERS } from '../data/monsters'
import { addMark, addShot, battle, hurtPlayer, mobLeash, spawnMob, type Mob } from './battle'
import { stepBrain } from './dungeons/roleAI'
import { moveToward } from './mobMove'
import { player } from './playerState'
import { hidden, stealth } from './stealth'

/*
 * AI quái (đặc tả mục 13): tuần tra → phát hiện → đuổi → báo đòn (≥ 0.6 s, có dấu trên đất) → đánh → hồi → quay về.
 * Rời chỗ sinh quá 25 m thì quay về và hồi đầy máu. Trùm có thêm cơ chế riêng.
 */

const DETECT = 9
const DETECT_BOSS = 18

/** Bắt đầu báo đòn: cận chiến đánh vào vùng trước mặt, đánh xa bắn đạn khi hết báo đòn */
function startWindup(m: Mob, scale = 1) {
  const def = MONSTERS[m.id]
  m.state = 'windup'
  m.timer = def.windup * (m.boss?.enraged ? 0.7 : 1) * scale
  m.facing = Math.atan2(player.x - m.x, player.z - m.z)
  if (def.range <= 3) {
    const reach = def.range * 0.6
    m.attackX = m.x + Math.sin(m.facing) * reach
    m.attackZ = m.z + Math.cos(m.facing) * reach
    addMark(m.attackX, m.attackZ, def.range * 0.65, m.timer)
  } else {
    m.attackX = player.x
    m.attackZ = player.z
  }
}

function strike(m: Mob) {
  const def = MONSTERS[m.id]
  if (def.range <= 3) {
    if (Math.hypot(player.x - m.attackX, player.z - m.attackZ) < def.range * 0.65 + 0.3) hurtPlayer(m.atk, 1, m.x, m.z, { melee: m })
  } else addShot(m.x, m.z, m.attackX - m.x, m.attackZ - m.z, 11, def.range * 1.6, false, { atk: m.atk, kind: 3 })
  m.state = 'recover'
  m.timer = 0.8 + battle.rand() * 0.6
}

/** Cơ chế riêng của trùm; trả về true nếu đã tự điều khiển lượt này */
function bossStep(m: Mob, dt: number, dist: number): boolean {
  const b = m.boss!
  const def = MONSTERS[m.id]
  b.t -= dt
  b.t2 -= dt
  if (b.stunned > 0) {
    b.stunned -= dt
    return true
  }
  switch (m.id) {
    case 'slime-king': {
      // dưới 50% HP: tách slime nhỏ (tối đa 6)
      if (m.hp < m.max * 0.5 && b.splits < 6 && b.t2 <= 0) {
        for (let i = 0; i < 2; i++) spawnMob('slime', m.x + (battle.rand() - 0.5) * 3, m.z + (battle.rand() - 0.5) * 3, { minion: true })
        b.splits += 2
        b.t2 = 8
      }
      if (b.phase === 1) {
        // đang nhảy: bay về chỗ đã đánh dấu rồi dập
        m.timer -= dt
        const u = 1 - Math.max(0, m.timer) / 1.0
        m.x += (m.attackX - m.x) * Math.min(1, dt * 4)
        m.z += (m.attackZ - m.z) * Math.min(1, dt * 4)
        m.y = Math.sin(Math.min(1, u) * Math.PI) * 3
        if (m.timer <= 0) {
          m.y = 0
          b.phase = 0
          battle.shake = 0.5
          // dập từ trên cao xuống: không đỡ được
          if (Math.hypot(player.x - m.attackX, player.z - m.attackZ) < 3.4) hurtPlayer(m.atk, 1.5, m.x, m.z, { unblockable: true })
          m.state = 'recover'
          m.timer = 1.2
        }
        return true
      }
      if (b.t <= 0 && dist < 14) {
        b.phase = 1
        b.t = 7
        m.timer = 1.0
        m.attackX = player.x
        m.attackZ = player.z
        addMark(player.x, player.z, 3.2, 1.0, 0, 0, 0, true)
        return true
      }
      return false
    }
    case 'goblin-chief': {
      if (!b.enraged && m.hp < m.max * 0.4) {
        b.enraged = true
        battle.shake = 0.3
      }
      const adds = battle.mobs.filter((x) => x.minion && x.state !== 'dead').length
      if (b.t2 <= 0 && adds < 4) {
        for (let i = 0; i < 2; i++) spawnMob('goblin-scout', m.x + (battle.rand() - 0.5) * 4, m.z + (battle.rand() - 0.5) * 4, { minion: true })
        b.t2 = 14
      }
      return false
    }
    case 'golem': {
      // húc: báo đường thẳng 1 s rồi lao 12 m; đâm vào cột / tường thì choáng 4 s và lộ lõi (nhận gấp đôi sát thương)
      if (b.phase === 1) {
        m.timer -= dt
        if (m.timer > 0) return true
        b.phase = 2
        m.timer = 0.9
      }
      if (b.phase === 2) {
        m.timer -= dt
        const sp = 14
        const bx = m.x
        const bz = m.z
        m.x += Math.sin(m.facing) * sp * dt
        m.z += Math.cos(m.facing) * sp * dt
        const r = resolveCollisions(m.x, m.z, 0.35 * def.size, 0)
        const hitWall = Math.abs(r.x - m.x) + Math.abs(r.z - m.z) > 0.05
        m.x = r.x
        m.z = r.z
        if (Math.hypot(player.x - m.x, player.z - m.z) < 1.8 && m.hitBy !== -2) {
          hurtPlayer(m.atk, 1.4, bx, bz, { melee: m })
          m.hitBy = -2
        }
        if (hitWall) {
          b.stunned = 4
          battle.shake = 0.6
        }
        if (hitWall || m.timer <= 0) {
          b.phase = 0
          m.hitBy = -1
          m.state = 'recover'
          m.timer = 0.6
        }
        return true
      }
      if (b.t <= 0 && dist > 3 && dist < 16) {
        b.phase = 1
        b.t = 8
        m.timer = 1.0
        m.facing = Math.atan2(player.x - m.x, player.z - m.z)
        addMark(m.x + Math.sin(m.facing) * 6, m.z + Math.cos(m.facing) * 6, 1.2, 1.0, 12, m.facing)
        return true
      }
      return false
    }
    case 'swamp-witch': {
      // dịch chuyển + phân thân, vùng độc dưới chân người chơi
      if (b.t <= 0) {
        b.t = 9
        const a = battle.rand() * Math.PI * 2
        m.x = m.homeX + Math.cos(a) * 6
        m.z = m.homeZ + Math.sin(a) * 6
        for (let i = 0; i < 2; i++) {
          const c = spawnMob('phantom', m.homeX + Math.cos(a + 2 + i * 2) * 6, m.homeZ + Math.sin(a + 2 + i * 2) * 6, { minion: true })
          c.hp = c.max = 60
          c.atk = Math.round(m.atk * 0.3)
        }
      }
      if (b.t2 <= 0) {
        b.t2 = 6
        addMark(player.x, player.z, 2.6, 6, 0, 0, Math.round(m.atk * 0.25), true)
      }
      return false
    }
    case 'abyss-dragon': {
      if (!b.enraged && m.hp < m.max * 0.3) {
        b.enraged = true
        battle.shake = 0.6
      }
      if (b.flying > 0) {
        b.flying -= dt
        m.y = Math.min(6, m.y + dt * 6)
        m.timer -= dt
        // phun lửa: báo vệt cháy 0.8 s (phase 3) rồi gây sát thương ở đúng chỗ đã báo
        if (b.phase === 3 && m.timer <= 1.2) {
          b.phase = 0
          // lửa phun từ trên không: không đỡ được
          if (Math.hypot(player.x - m.attackX, player.z - m.attackZ) < 3.2) hurtPlayer(m.atk, 1.6, m.x, m.z, { unblockable: true })
        }
        if (m.timer <= 0) {
          m.facing = Math.atan2(player.x - m.x, player.z - m.z)
          m.attackX = player.x
          m.attackZ = player.z
          addMark(m.x + Math.sin(m.facing) * 6, m.z + Math.cos(m.facing) * 6, 3, 0.8, 12, m.facing, 0, true)
          b.phase = 3
          m.timer = 2
        }
        if (b.flying <= 0) m.y = 0
        return true
      }
      if (b.t2 <= 0) {
        b.t2 = b.enraged ? 14 : 20
        b.flying = 6
        m.timer = 1
        return true
      }
      return false
    }
  }
  return false
}

/** Một bước AI cho mọi quái còn sống */
export function stepMobs(dt: number) {
  const t = battle.time
  const unseen = hidden()
  for (const m of battle.mobs) {
    if (m.state === 'dead') continue
    const def = MONSTERS[m.id]
    m.flash = Math.max(0, m.flash - dt)
    if (m.poisonUntil > t) {
      m.hp -= m.poisonDps * dt
      if (m.hp <= 0) {
        m.hp = 1
        m.poisonUntil = 0
      }
    }
    if (m.stunUntil > t && !m.boss) {
      // choáng: huỷ đòn đang báo, đứng yên tới hết choáng
      if (m.state === 'windup') {
        m.state = 'recover'
        m.timer = 0.3
      }
      continue
    }
    if (m.brain) {
      stepBrain(m, m.brain, dt, unseen)
      continue
    }
    const taunted = m.tauntUntil > t
    if (taunted && (m.state === 'idle' || m.state === 'patrol' || m.state === 'return')) m.state = 'chase'
    const dist = Math.hypot(player.x - m.x, player.z - m.z)
    const fromHome = Math.hypot(m.x - m.homeX, m.z - m.homeZ)
    const speed = def.speed * (m.slowUntil > t ? 0.5 : 1) * (m.boss?.enraged ? 1.5 : 1)
    if (m.boss && m.state !== 'return' && bossStep(m, dt, dist)) continue

    switch (m.state) {
      case 'idle':
      case 'patrol': {
        m.timer -= dt
        if ((!unseen || def.boss) && dist < (def.boss ? DETECT_BOSS : DETECT)) {
          m.state = 'chase'
          break
        }
        if (m.timer <= 0) {
          m.state = m.state === 'idle' ? 'patrol' : 'idle'
          m.timer = 2 + battle.rand() * 3
          m.tx = m.homeX + (battle.rand() - 0.5) * 8
          m.tz = m.homeZ + (battle.rand() - 0.5) * 8
        }
        // quái lang thang: luôn bước theo điểm nhà đang di chuyển trên lộ trình
        if (m.roam) {
          m.state = 'patrol'
          moveToward(m, m.homeX, m.homeZ, def.speed * 0.45, dt, 0.5)
        } else if (m.state === 'patrol') moveToward(m, m.tx, m.tz, def.speed * 0.4, dt, 0.2)
        break
      }
      case 'chase': {
        // ẩn thân: quái thường mất mục tiêu, trùm thì không
        if (unseen && !def.boss) {
          m.state = 'search'
          break
        }
        if (fromHome > mobLeash && !m.minion && !taunted) {
          m.state = 'return'
          break
        }
        const reach = def.range <= 3 ? def.range * 0.8 : Math.min(def.range * 0.8, 8)
        if (dist <= reach) startWindup(m)
        else moveToward(m, player.x, player.z, speed, dt, reach * 0.9)
        break
      }
      case 'search':
        if (unseen) moveToward(m, stealth.seenX, stealth.seenZ, speed, dt, 0.6)
        // hết ẩn thân: thấy lại thì đuổi tiếp; trong hầm ngục cửa phòng đang khoá nên không bỏ cuộc
        else m.state = battle.inDungeon || m.minion || dist < DETECT ? 'chase' : 'return'
        break
      case 'windup':
        m.timer -= dt
        if (m.timer <= 0) strike(m)
        break
      case 'recover':
        m.timer -= dt
        if (m.timer <= 0) m.state = 'chase'
        break
      case 'return': {
        const d = moveToward(m, m.homeX, m.homeZ, def.speed * 1.3, dt, 0.3)
        if (d >= 0 && d <= 0.4) {
          m.hp = m.max
          m.state = 'idle'
          m.timer = 1
        }
        break
      }
    }
  }
  // vùng độc kéo dài: gây sát thương theo giây khi đứng trong
  for (const k of battle.marks) {
    if (!k.alive) continue
    k.t += dt
    if (k.hurt && Math.hypot(player.x - k.x, player.z - k.z) < k.r && Math.floor((k.t - dt) * 2) !== Math.floor(k.t * 2)) hurtPlayer(k.hurt * 2, 0.5, k.x, k.z, { unblockable: true })
    if (k.t >= k.dur) k.alive = false
  }
}
