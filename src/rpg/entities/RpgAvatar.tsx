import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { input } from '../../shared/engine/input'
import { useCharacter } from '../../shared/character/useCharacter'
import type { ModelId } from '../../shared/character/kaykitAssets'
import { useRpg } from '../systems/rpgStore'
import { weaponKind } from '../systems/combat'
import { useGather } from '../world/gather'
import { pc } from './playerCombat'
import { playerFx } from './playerFx'

/*
 * Hình người chơi: nhân vật KayKit, cầm vũ khí theo loại đang trang bị.
 * Animation đọc trạng thái mô phỏng (tốc độ, lăn né, đánh, trúng đòn, đào) mỗi khung; không qua React.
 */

export function RpgAvatar({ model, motion }: { model: ModelId; motion: React.RefObject<{ speed: number }> }) {
  const ch = useCharacter(model, { weapons: true })
  const kind = useRpg((s) => weaponKind(s.game))
  const seen = useRef({ attack: playerFx.attack, hit: playerFx.hit, interact: playerFx.interact, cheer: playerFx.cheer, rolling: false, dead: false })

  useEffect(() => ch.setWeapon(kind), [ch, kind])

  useFrame((_, dt) => {
    const a = ch.animator
    const s = seen.current
    const speed = motion.current.speed
    a.setMotion(speed, input.run && speed > 2.6)
    if (playerFx.dead !== s.dead) {
      s.dead = playerFx.dead
      if (s.dead) a.play('death')
      else a.revive()
    }
    const rolling = pc.dodgeT > 0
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
    a.setHolding(useGather.getState().active)
    a.update(Math.min(dt, 0.1))
  })

  return <primitive object={ch.root} />
}
