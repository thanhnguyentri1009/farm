import { RESPAWN_SECONDS } from '../../data/monsters'
import { ROAMERS, WORLD_CAMPS, roamerAt } from '../../data/worldSpawns'
import { inSafeZone } from '../../data/dungeons/forest'
import { battle, removeMobs, spawnMob, type Mob } from '../../entities/battle'
import { player } from '../../entities/playerState'

/*
 * Bộ sinh quái của thế giới lớn: chỉ trại / quái lang thang gần người chơi mới có quái thật trong trận
 * (AI và va chạm chỉ chạy cho chúng); ra xa thì gỡ đi. Trại đã bị dọn (có quái chết) nhớ thời điểm hồi,
 * quay lại sớm vẫn trống. Kiểm tra 2 lần / giây, không chạy mỗi khung.
 */

const SPAWN = 85
const DESPAWN = 125
const ROAMER_RESPAWN = 180
const TICK = 0.5

const now = () => performance.now() / 1000
const busy = (m: Mob) => m.state === 'chase' || m.state === 'windup' || m.state === 'recover' || m.state === 'search'

const camps = new Map<number, Mob[]>()
const cleared = new Map<number, number>()
const roamers = new Map<number, Mob>()
const roamerDead = new Map<number, number>()
const pos = { x: 0, z: 0 }
let acc = 0

/** Gọi khi vào thế giới (trận vừa reset): quên quái đang sống, giữ hạn hồi của trại đã dọn */
export function resetWorldMobs() {
  camps.clear()
  roamers.clear()
  acc = TICK
}

export function stepWorldMobs(dt: number) {
  const t = now()
  // điểm nhà của quái lang thang trượt theo lộ trình mỗi khung (để chúng đi mượt)
  for (const [id, m] of roamers) {
    roamerAt(ROAMERS[id], t, pos)
    m.homeX = pos.x
    m.homeZ = pos.z
  }
  acc += dt
  if (acc < TICK) return
  acc = 0
  const gone = new Set<Mob>()
  // trại và cửa hầm là vùng an toàn: quái đuổi tới mép thì quay về
  for (const m of battle.mobs) if (busy(m) && inSafeZone(m.x, m.z)) m.state = 'return'

  for (const c of WORLD_CAMPS) {
    const d = Math.hypot(c.x - player.x, c.z - player.z)
    const live = camps.get(c.id)
    if (!live) {
      if (d < SPAWN && (cleared.get(c.id) ?? 0) <= t)
        camps.set(c.id, c.mobs.map((m, i) => spawnMob(m.id, c.x + Math.cos(i * 2.1) * 2.5, c.z + Math.sin(i * 2.1) * 2.5, { elite: m.elite })))
    } else if (d > DESPAWN && !live.some(busy)) {
      // trại có quái đã chết: lần sau tới sớm vẫn trống tới khi hết hạn hồi
      if (live.some((m) => m.state === 'dead')) cleared.set(c.id, t + RESPAWN_SECONDS)
      for (const m of live) gone.add(m)
      camps.delete(c.id)
    }
  }

  for (const ro of ROAMERS) {
    const m = roamers.get(ro.id)
    if (m) {
      if (m.state === 'dead') {
        // để xác nằm vài giây (hoạt ảnh chết) rồi mới gỡ; hồi sau ROAMER_RESPAWN ở chỗ khác trên lộ trình
        if (!roamerDead.has(ro.id) || (roamerDead.get(ro.id) ?? 0) <= t) roamerDead.set(ro.id, t + ROAMER_RESPAWN)
        if (t > (roamerDead.get(ro.id) ?? 0) - ROAMER_RESPAWN + 4) {
          gone.add(m)
          roamers.delete(ro.id)
        }
      } else if (Math.hypot(m.x - player.x, m.z - player.z) > DESPAWN && !busy(m)) {
        gone.add(m)
        roamers.delete(ro.id)
      }
      continue
    }
    if ((roamerDead.get(ro.id) ?? 0) > t) continue
    roamerAt(ro, t, pos)
    if (Math.hypot(pos.x - player.x, pos.z - player.z) < SPAWN) roamers.set(ro.id, spawnMob(ro.mob, pos.x, pos.z, { elite: ro.elite, roam: true }))
  }

  if (gone.size) removeMobs((m) => gone.has(m))
}
