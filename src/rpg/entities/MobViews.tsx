import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MONSTERS } from '../data/monsters'
import { battle, type Mob } from './battle'
import { MONSTER_MAT, monsterGeometry } from './monsterModels'
import { MONSTER_ART, MonsterRig, prepareMonster } from './monsterRig'
import type { SceneRuntime } from '../world/runtime'
import { sim } from './playerState'

/*
 * Hình ảnh quái: model có xương + animation (monsterRig) nếu loại quái có model, trong lúc đang nạp
 * (hoặc loại chưa có model) thì dùng khối gộp cũ. Vị trí đọc từ `battle.mobs` mỗi khung hình.
 * Danh sách chỉ dựng lại khi `battle.version` đổi (sinh / chết), không mỗi khung.
 */

const ELITE_RING = new THREE.RingGeometry(0.55, 0.75, 24).rotateX(-Math.PI / 2)
const ELITE_MAT = new THREE.MeshBasicMaterial({ color: '#ffcf4a', transparent: true, opacity: 0.7, depthWrite: false })
/** Sau khi ngã chết bao lâu thì ẩn xác (giây) */
const CORPSE_TIME = 1.6
/** Quái xa camera hơn khoảng này: animation cập nhật thưa */
const ANIM_NEAR = 40

const FLOATING = (shape: string) => shape === 'flyer' || shape === 'ghost'

function MobView({ mob, floorAt }: { mob: Mob; floorAt: SceneRuntime['floorAt'] }) {
  const ref = useRef<THREE.Group>(null)
  const def = MONSTERS[mob.id]
  const size = def.size * (mob.elite ? 1.25 : 1)
  const art = MONSTER_ART[mob.id]
  const [rig, setRig] = useState<MonsterRig | null>(null)
  const st = useRef({ x: mob.x, z: mob.z, state: mob.state, flash: 0, deadT: 0, acc: 0 })

  useEffect(() => {
    let alive = true
    let made: MonsterRig | null = null
    void prepareMonster(mob.id)?.then(
      (p) => {
        if (!alive || !art) return
        made = new MonsterRig(p, art)
        setRig(made)
      },
      () => undefined, // nạp lỗi: giữ khối cũ
    )
    return () => {
      alive = false
      made?.dispose()
    }
  }, [mob.id, art])

  useFrame(({ clock, camera }, dt) => {
    const g = ref.current
    if (!g) return
    const s = st.current
    const t = clock.elapsedTime + mob.uid
    // vị trí vẽ: nội suy giữa hai bước mô phỏng (mượt ở mọi fps, khớp với camera)
    const x = mob.px + (mob.x - mob.px) * sim.alpha
    const z = mob.pz + (mob.z - mob.pz) * sim.alpha
    // tốc độ thật từ độ dời vị trí (không cấp phát)
    const speed = dt > 0 ? Math.hypot(x - s.x, z - s.z) / dt : 0
    s.x = x
    s.z = z

    if (mob.state === 'dead') {
      if (s.state !== 'dead') {
        s.deadT = 0
        rig?.play('death')
      }
      s.deadT += dt
      // có model: để xác nằm lại một lúc rồi biến mất; khối cũ ẩn ngay
      g.visible = !!rig && s.deadT < CORPSE_TIME
    } else {
      g.visible = true
      if (rig) {
        if (s.state === 'dead') rig.play('idle') // vừa hồi sinh: đứng dậy từ tư thế chết
        else if (mob.state === 'windup' && s.state !== 'windup') {
          // đòn đánh khớp thời gian báo đòn: cú đánh rơi vào cuối pha báo
          const windup = def.windup * (mob.boss ? 1.2 : 1)
          rig.play('attack', Math.min(2.5, Math.max(0.6, (rig.duration('attack') * 0.55) / windup)))
        } else if (mob.flash > s.flash + 0.01) rig.play('hit', 1.3)
        else rig.loop(speed < 0.25 ? 'idle' : speed > def.speed * 0.75 ? 'run' : 'walk', speed < 0.25 ? 1 : Math.min(1.6, Math.max(0.7, speed / (def.speed * 0.7))))
      }
    }
    s.state = mob.state
    s.flash = mob.flash
    if (!g.visible) return

    const ground = floorAt(x, z, 0)
    const fly = FLOATING(def.shape) ? 0.3 + Math.sin(t * 3) * 0.15 : 0
    g.position.set(x, ground + mob.y + fly, z)
    g.rotation.y = mob.facing

    if (rig) {
      g.rotation.x = 0
      g.rotation.z = mob.boss && mob.boss.stunned > 0 ? Math.sin(t * 10) * 0.08 : 0
      g.scale.setScalar(size)
      // quái xa: cập nhật animation ~10 lần / giây
      const far = Math.hypot(camera.position.x - x, camera.position.z - z) > ANIM_NEAR
      s.acc += dt
      if (!far || s.acc > 0.1) {
        rig.update(s.acc)
        s.acc = 0
      }
      return
    }
    // khối cũ: báo đòn thì phồng lên và ngả ra sau; trúng đòn thì nảy
    let sx = 1
    let sy = 1
    if (mob.state === 'windup') {
      sy = 1.12
      sx = 0.94
      g.rotation.x = -0.18
    } else {
      g.rotation.x = 0
      if (def.shape === 'slime') sy = 1 + Math.sin(t * 6) * 0.06
    }
    if (mob.flash > 0) {
      sx *= 1.12
      sy *= 0.9
    }
    g.rotation.z = mob.boss && mob.boss.stunned > 0 ? Math.sin(t * 10) * 0.08 : 0
    g.scale.set(size * sx, size * sy, size * sx)
  })
  return (
    <group ref={ref}>
      {rig ? <primitive object={rig.root} /> : <mesh geometry={monsterGeometry(mob.id)} material={MONSTER_MAT} castShadow />}
      {mob.elite && <mesh geometry={ELITE_RING} material={ELITE_MAT} position-y={0.04} />}
    </group>
  )
}

export function MobViews({ floorAt }: { floorAt: SceneRuntime['floorAt'] }) {
  const [list, setList] = useState<Mob[]>([])
  const seen = useRef(-1)
  useFrame(() => {
    if (seen.current === battle.version) return
    seen.current = battle.version
    // chỉ dựng lại khi thêm / bớt con (đổi trạng thái chết thì MobView tự xử lý)
    if (list.length !== battle.mobs.length || list.some((m, i) => m !== battle.mobs[i])) setList([...battle.mobs])
  })
  return (
    <>
      {list.map((m) => (
        <MobView key={m.uid} mob={m} floorAt={floorAt} />
      ))}
    </>
  )
}
