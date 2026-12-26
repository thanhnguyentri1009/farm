import { existsSync, readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { heroClips, readHeroClips } from '../../shared/character/hero/heroClips'
import { HERO_LOOKS, TOWN_LOOKS, makeHeroBones } from '../../shared/character/hero/heroModel'
import { SkirtSim, type SkirtData } from '../../shared/character/hero/skirtSim'
import { rigClips } from '../../shared/character/rig/clips'
import { BONE_NAMES } from '../../shared/character/rig/skeleton'
import { CLASSES } from '../data/classes'
import { CITIZEN_MODELS, NPCS } from '../data/town'

const DIR = 'public/assets/models/heroes'
type Gltf = { nodes: { name: string; translation?: number[]; rotation?: number[]; children?: number[] }[]; meshes: { extras: { skirt?: SkirtData } }[]; skins: { joints: number[] }[] }

const readGltf = (id: string) => {
  const b = readFileSync(`${DIR}/${id}.glb`)
  return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as Gltf
}
const file = readFileSync(`${DIR}/clips.bin`)
const moves = readHeroClips(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)

function rig(id: string) {
  const g = readGltf(id)
  const joints = g.skins[0].joints
  const make = () => makeHeroBones(joints.map((n) => ({
    name: g.nodes[n].name,
    parent: joints.findIndex((p) => g.nodes[p].children?.includes(n)),
    pos: new THREE.Vector3(...(g.nodes[n].translation ?? [0, 0, 0])),
    quat: new THREE.Quaternion(...(g.nodes[n].rotation ?? [0, 0, 0, 1])),
  })))
  const skirt = g.meshes[0].extras.skirt
  const root = new THREE.Group()
  const bones = make()
  root.add(bones[0])
  root.updateMatrixWorld(true)
  const at = (n: string) => root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3())
  const clips = heroClips(moves, { hips: at('hips').toArray(), shoulderY: at('upperArmL').y, make }, at('thighL').y - at('footL').y, { robe: !!skirt })
  return { root, clips, bones, skirt }
}

describe('hero models', () => {
  it('every class and townsperson has a model, its textures and every game bone', () => {
    for (const c of Object.values(CLASSES)) expect(HERO_LOOKS).toContain(c.modelId)
    for (const id of [...CITIZEN_MODELS, ...NPCS.map((n) => n.model)]) expect(TOWN_LOOKS).toContain(id)
    for (const id of [...HERO_LOOKS, ...TOWN_LOOKS]) {
      for (const kind of TOWN_LOOKS.includes(id) ? ['color', 'orm'] : ['color', 'normal', 'orm']) expect(existsSync(`${DIR}/${id}_${kind}.webp`), `${id} ${kind}`).toBe(true)
      const names = rig(id).bones.map((b) => b.name)
      for (const b of BONE_NAMES) expect(names, `${id} ${b}`).toContain(b)
    }
  })

  it('has every clip the game plays, on bones that exist', () => {
    const { clips, bones } = rig('mage')
    const names = new Set(bones.map((b) => b.name))
    for (const n of rigClips().keys()) expect(clips.has(n), n).toBe(true)
    for (const c of clips.values()) for (const t of c.tracks) expect(names.has(t.name.split('.')[0]), t.name).toBe(true)
  })

  it('robes always enclose the knees and ankles while walking and running', () => {
    for (const id of ['mage', 'summoner', 'healer', 'scholar', 'elder', 'matron', 'villager']) {
      const { root, clips, bones, skirt } = rig(id)
      const find = (n: string) => bones.find((b) => b.name === n)!
      const sim = new SkirtSim(find, skirt!)
      const mixer = new THREE.AnimationMixer(root)
      const hips = find('hips')
      for (const name of ['walk_staff', 'jog_staff', 'run_staff']) {
        mixer.stopAllAction()
        mixer.clipAction(clips.get(name)!).play()
        for (let f = 0; f < 90; f++) {
          mixer.update(1 / 60)
          sim.step(1 / 60)
          root.updateMatrixWorld(true)
          const local = (b: string, v = new THREE.Vector3()) => hips.worldToLocal(find(b).localToWorld(v))
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2
            const out = (p: THREE.Vector3) => p.x * Math.sin(a) + p.z * Math.cos(a)
            const top = local(`skirt${i}a`), mid = local(`skirt${i}b`)
            const hem = local(`skirt${i}b`, new THREE.Vector3(Math.sin(a) * (skirt!.rHem[i] - skirt!.rKnee[i]), skirt!.hem - skirt!.knee, Math.cos(a) * (skirt!.rHem[i] - skirt!.rKnee[i])))
            for (const j of ['shinL', 'shinR', 'footL', 'footR']) {
              const p = local(j)
              const [u, w] = p.y > mid.y ? [top, mid] : [mid, hem]
              if (p.y < w.y) continue // thấp hơn gấu áo: chỉ là bàn chân
              const k = (u.y - p.y) / (u.y - w.y)
              expect(out(p), `${id} ${name} f${f} rib${i} ${j}`).toBeLessThan(out(u) + (out(w) - out(u)) * k)
            }
          }
        }
      }
    }
  })
})
