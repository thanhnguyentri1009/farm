import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { input } from '../../shared/engine/input'
import { useCharacter } from '../../shared/character/useCharacter'
import type { LookId } from '../../shared/character/rig/looks'
import { BOW_DRAW } from '../../shared/character/rig/clips'
import type { AnimStyle } from '../../shared/character/characterLoader'
import type { WeaponKind } from '../data/items'
import { itemDef } from '../data/items'
import { useRpg } from '../systems/rpgStore'
import { handMode, weaponKind } from '../systems/combat'
import { buildHandItem, hasHandModel } from './handItems'
import { pc } from './playerCombat'
import { blockDef, guarding } from './guard'
import { playerFx } from './playerFx'
import { hidden } from './stealth'
import { PLAYER } from '../../shared/engine/config'
import { SKILLS } from '../data/skills'

/*
 * Hình người chơi: nhân vật tự dựng (rig/). Tay phải cầm đúng món ở ô tiện ích đang chọn (cuốc, bình thuốc…);
 * ô trống thì cầm vũ khí đang trang bị. Không tự đổi sang vũ khí khi đánh: đánh phải chọn ô vũ khí trước.
 * Animation và đồ cầm tay đọc trạng thái mô phỏng mỗi khung; không qua React.
 */

/** Tư thế giữ dây cung căng (dừng clip bắn cung ở đây khi còn giữ nút đánh) */
const BOW_HOLD = { name: 'attack_bow', t: BOW_DRAW.hold }

export function RpgAvatar({ model, motion }: { model: LookId; motion: React.RefObject<{ speed: number }> }) {
  const ch = useCharacter(model)
  const seen = useRef({ attack: playerFx.attack, hit: playerFx.hit, interact: playerFx.interact, cheer: playerFx.cheer, rolling: false, dead: false })
  // đồ đang hiện trên tay: so sánh chuỗi id (không cấp phát) để chỉ đổi khi thật sự khác
  const hand = useRef<{ weapon: WeaponKind | null | undefined; item: string | null | undefined; token: number }>({ weapon: undefined, item: undefined, token: 0 })
  const warmed = useRef<typeof ch | null>(null)

  // model mới (đổi class / StrictMode) → buộc gắn lại vũ khí và đồ cầm tay
  useEffect(() => {
    hand.current.weapon = undefined
    hand.current.item = undefined
  }, [ch])

  useFrame(({ gl, scene, camera }, dt) => {
    const a = ch.animator
    const s = seen.current
    // đang lướt: chạy hết tốc độ thay vì lăn
    const speed = pc.gliding ? PLAYER.runSpeed : motion.current.speed
    a.setMotion(speed, pc.gliding || (input.run && speed > 2.6))
    if (playerFx.dead !== s.dead) {
      s.dead = playerFx.dead
      if (s.dead) a.play('death')
      else a.revive()
    }
    const rolling = pc.dodgeT > 0 && !pc.gliding
    if (rolling && !s.rolling) a.play('roll')
    s.rolling = rolling
    if (playerFx.hit !== s.hit) a.play('hit')
    if (playerFx.attack !== s.attack) a.play('attack')
    if (playerFx.interact !== s.interact) a.play('interact')
    if (playerFx.cheer !== s.cheer) a.play('cheer')
    s.hit = playerFx.hit
    s.attack = playerFx.attack
    s.interact = playerFx.interact
    s.cheer = playerFx.cheer
    a.hold = pc.holding && pc.release ? BOW_HOLD : null
    // ─── đồ trên tay ───
    const g = useRpg.getState().game
    const mode = handMode(g)
    let weapon = mode === 'empty' ? null : weaponKind(g)
    let item: string | null = null
    const heldId = g.hand[g.held]
    if (heldId && mode !== 'empty') {
      const w = itemDef(heldId).weapon
      if (w) weapon = w // cầm một vũ khí khác trong ô tiện ích: hiện vũ khí đó
      else if (hasHandModel(heldId)) item = heldId
    }
    const h = hand.current
    if (weapon !== h.weapon) {
      h.weapon = weapon
      ch.setWeapon(weapon)
    }
    if (item !== h.item) {
      h.item = item
      const token = ++h.token
      if (!item) ch.setHeld(null)
      else
        void buildHandItem(item).then(
          (obj) => token === h.token && ch.setHeld(obj),
          () => token === h.token && ch.setHeld(null),
        )
    }
    // tư thế theo đồ cầm: cúp → bổ cúp; đồ thường → tay không; còn lại theo vũ khí (so sánh trong animator, không cấp phát)
    // giơ khiên khi đang đỡ đòn bằng vũ khí có khiên
    const shield = !item && guarding() && blockDef()?.shieldPose
    const style: AnimStyle = item ? (item.startsWith('pick-') ? 'pick' : 'none') : shield ? 'guard' : (weapon ?? 'none')
    ch.setStyle(style)
    // ẩn thân: hiện mờ. Dựng sẵn shader trong suốt sau khi vũ khí đã gắn để lần ẩn đầu tiên không khựng
    if (warmed.current !== ch && weapon && SKILLS[weapon].some((k) => k.effect.type === 'stealth')) {
      warmed.current = ch
      ch.setGhost(true)
      gl.compile(ch.root, camera, scene)
    }
    ch.setGhost(hidden())

    a.update(Math.min(dt, 0.1))
  })

  return <primitive object={ch.root} />
}
