import type { SceneRuntime } from '../world/runtime'
import { CaveMobs } from './dungeons/CaveMobs'
import { RigMobs, type Kind } from './dungeons/RigMobs'
import { monsterGeometry } from './monsterModels'

/*
 * Quái ngoài đồng và hầm cũ: mỗi loài một InstancedMesh với model thật (creatures/creatureModel), slime vẽ chung với hầm ngục.
 * `h` = cao (dơi, ong: sải cánh / thân dài) bao nhiêu mét khi size = 1; `fly` = độ cao bay.
 */
const kind = (id: string, h: number, fly?: number, max = 16): Kind => ({ geo: monsterGeometry(id), model: { id, h, fly }, max, stride: 4 })

const KINDS: Record<string, Kind> = {
  'horn-rabbit': kind('horn-rabbit', 1.25),
  'field-wolf': kind('field-wolf', 1.05),
  'goblin-scout': kind('goblin-scout', 1.5),
  'goblin-warrior': kind('goblin-warrior', 1.45),
  'goblin-chief': kind('goblin-chief', 1.4, 0, 2),
  'forest-spider': kind('forest-spider', 1.25, 0.8),
  'cave-bat': kind('cave-bat', 1.9, 1.1),
  'bone-miner': kind('bone-miner', 1.7),
  stoneman: kind('stoneman', 1.35),
  golem: kind('golem', 1.35, 0, 2),
  'poison-frog': kind('poison-frog', 0.9),
  phantom: kind('phantom', 1.75),
  'hollow-knight': kind('hollow-knight', 1.7),
  'swamp-witch': kind('swamp-witch', 1.15, 0, 2),
  'fire-salamander': kind('fire-salamander', 1.05),
  'horned-demon': kind('horned-demon', 1.6),
  'lava-warden': kind('lava-warden', 1.5),
  'abyss-dragon': kind('abyss-dragon', 1.4, 0, 2),
}

export function MobViews({ floorAt }: { floorAt: SceneRuntime['floorAt'] }) {
  return (
    <>
      <RigMobs floorAt={floorAt} kinds={KINDS} />
      <CaveMobs floorAt={floorAt} />
    </>
  )
}
