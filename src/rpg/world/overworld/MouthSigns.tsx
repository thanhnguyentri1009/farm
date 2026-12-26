import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { IS_MOBILE } from '../../../shared/engine/config'
import { dungeonOf } from '../../data/dungeons'
import type { Mouth } from '../../data/dungeons/forest'
import { heightAt } from '../../data/world'
import { dungeonLock, progressOf } from '../../systems/dungeons/progress'
import { player } from '../../entities/playerState'
import { useRpg } from '../../systems/rpgStore'

/** Từ đây thấy tên hầm; tới gần hơn mới hiện cấp và trạng thái */
const SEEN = 40
const READ = 20
/** Đứng ngay cửa thì nút tương tác đã ghi tên, ẩn biển cho đỡ che nhân vật */
const AT_DOOR = IS_MOBILE ? 10 : 5

/** Tên hầm lơ lửng trên cửa rừng: DOM cập nhật trực tiếp, chung lớp với nhãn quái nên luôn nằm dưới HUD */
export function MouthSigns({ mouths }: { mouths: readonly Mouth[] }) {
  const v = useMemo(() => new THREE.Vector3(), [])
  const layer = useMemo(() => {
    const root = document.createElement('div')
    root.className = 'rpg-labels'
    const signs = mouths.map((m) => {
      const el = root.appendChild(document.createElement('div'))
      el.className = 'rpg-mouthsign'
      el.appendChild(document.createElement('b')).textContent = dungeonOf(m.dungeon).name
      const info = el.appendChild(document.createElement('span'))
      return { el, info, m, y: heightAt(m.x, m.z) + 5.4 }
    })
    return { root, signs }
  }, [mouths])
  useEffect(() => {
    document.body.appendChild(layer.root)
    return () => layer.root.remove()
  }, [layer])
  useFrame(({ camera, size }) => {
    for (const s of layer.signs) {
      const d = Math.hypot(camera.position.x - s.m.x, camera.position.z - s.m.z)
      const on = d < SEEN + 5 && Math.hypot(player.x - s.m.x, player.z - s.m.z) > AT_DOOR && v.set(s.m.x, s.y, s.m.z).project(camera).z < 1
      if ((s.el.style.display === 'block') !== on) s.el.style.display = on ? 'block' : 'none'
      if (!on) continue
      s.el.style.opacity = Math.min(1, (SEEN + 5 - d) / 6).toFixed(2)
      // không cho trôi lên vùng tên khu vực và khung mẹo (cao cố định khoảng 135 px)
      const y = Math.max(Math.min(196, size.height * 0.48), (-v.y * 0.5 + 0.5) * size.height)
      s.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * size.width}px, ${y}px) translate(-50%, -100%)`
      const read = d < READ + 5
      if (read) {
        const g = useRpg.getState().game
        const def = dungeonOf(s.m.dungeon)
        const locked = !!dungeonLock(g, def.id)
        const text = `Lv ${def.levels[0]}–${def.levels[1]} · ${locked ? 'Sealed' : `Floors ${progressOf(g, def.id).completed.length}/10`}`
        if (s.info.textContent !== text) s.info.textContent = text
        if (s.el.classList.contains('sealed') !== locked) s.el.classList.toggle('sealed', locked)
      }
      if ((s.info.style.display === 'none') === read) s.info.style.display = read ? 'block' : 'none'
    }
  })
  return null
}
