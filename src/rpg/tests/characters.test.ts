/// <reference types="node" />
import { beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { collectClips, createCharacter, prepareScene, scaleFor } from '../../shared/character/characterLoader'
import { CHARACTER_ANIMATIONS } from '../../shared/character/characterAnimations'
import { CHARACTER_HEIGHT, WEAPON_MOUNTS, type ModelId, type WeaponId } from '../../shared/character/kaykitAssets'
import { NPCS } from '../data/town'

/*
 * Nạp file KayKit thật trong Node (texture thay bằng texture rỗng vì Node không giải mã ảnh)
 * để kiểm tra: tên xương, gộp mesh, chiều cao, gắn vũ khí, đủ clip cho mọi trạng thái.
 */

const DIR = resolve(__dirname, '../../../public/assets/models/kaykit')
;(globalThis as { self?: unknown }).self ??= globalThis
const loader = new GLTFLoader()
loader.register((parser) => {
  parser.loadTexture = () => Promise.resolve(new THREE.Texture())
  return { name: 'stub-textures' }
})

function parse(file: string): Promise<GLTF> {
  let buf: Buffer
  if (file.endsWith('.gltf')) {
    // .gltf + .bin → GLB trong bộ nhớ (Node không tải được file / data URI qua FileLoader)
    const json = JSON.parse(readFileSync(`${DIR}/${file}`, 'utf8'))
    const bin = readFileSync(`${DIR}/weapons/${json.buffers[0].uri}`)
    json.buffers = [{ byteLength: bin.length }]
    const pad = (b: Buffer, c: number) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)])
    const j = pad(Buffer.from(JSON.stringify(json)), 0x20)
    const d = pad(bin, 0)
    const head = Buffer.alloc(12)
    head.writeUInt32LE(0x46546c67, 0)
    head.writeUInt32LE(2, 4)
    head.writeUInt32LE(12 + 8 + j.length + 8 + d.length, 8)
    const chunk = (len: number, type: number) => {
      const h = Buffer.alloc(8)
      h.writeUInt32LE(len, 0)
      h.writeUInt32LE(type, 4)
      return h
    }
    buf = Buffer.concat([head, chunk(j.length, 0x4e4f534a), j, chunk(d.length, 0x004e4942), d])
  } else buf = readFileSync(`${DIR}/${file}`)
  const data = new Uint8Array(buf).buffer
  return new Promise((res, rej) => loader.parse(data, '', res, rej))
}

const models: Partial<Record<ModelId, GLTF>> = {}
const weapons: Partial<Record<WeaponId, THREE.Object3D>> = {}
let clips: Map<string, THREE.AnimationClip>
let scale = 1

beforeAll(async () => {
  for (const id of ['Knight', 'Ranger', 'Mage', 'Rogue', 'Rogue_Hooded', 'Barbarian'] as ModelId[]) models[id] = await parse(`characters/${id}.glb`)
  for (const w of Object.values(WEAPON_MOUNTS).flat()) weapons[w.id] = (await parse(`weapons/${w.id}.gltf`)).scene
  clips = collectClips([(await parse('animations/Rig_Medium_General.glb')).animations, (await parse('animations/Rig_Medium_MovementBasic.glb')).animations])
  scale = scaleFor(models.Knight!.scene)
})

describe('KayKit characters', () => {
  it('every state maps to a real clip', () => {
    for (const [state, spec] of Object.entries(CHARACTER_ANIMATIONS)) expect(clips.has(spec.clip), `${state} → ${spec.clip}`).toBe(true)
  })

  it('clip tracks bind to bones that exist on every character (no missing-bone warnings)', () => {
    for (const g of Object.values(models)) {
      const names = new Set<string>()
      g!.scene.traverse((o) => names.add(o.name))
      for (const c of clips.values()) for (const t of c.tracks) expect(names.has(t.name.split('.')[0]), `${c.name}: ${t.name}`).toBe(true)
    }
  })

  it('clips never move the root horizontally', () => {
    for (const c of clips.values())
      for (const t of c.tracks)
        if (t.name === 'root.position')
          for (let i = 0; i < t.values.length; i += 3) {
            expect(t.values[i]).toBe(t.values[0])
            expect(t.values[i + 2]).toBe(t.values[2])
          }
  })

  it('is 1.75 m tall with feet on the ground, merged into one skinned mesh, holding only its class weapon', () => {
    const cases: [ModelId, keyof typeof WEAPON_MOUNTS][] = [['Knight', 'sword'], ['Ranger', 'bow'], ['Mage', 'staff']]
    for (const [id, kind] of cases) {
      const prepared = prepareScene(models[id]!.scene, scale)
      const ch = createCharacter(prepared, clips, weapons, { weapon: kind })
      ch.root.updateMatrixWorld(true)
      const skinned: THREE.SkinnedMesh[] = []
      ch.root.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && skinned.push(o as THREE.SkinnedMesh))
      expect(skinned.length).toBe(1)
      const body = skinned[0]
      body.skeleton.update()
      body.computeBoundingBox()
      const box = body.boundingBox!.clone().applyMatrix4(body.matrixWorld)
      expect(box.min.y).toBeCloseTo(0, 1)
      // cả bộ dùng chung tỉ lệ; mũ / phụ kiện có thể làm cao hơn chút
      expect(box.max.y).toBeGreaterThan(CHARACTER_HEIGHT * 0.9)
      expect(box.max.y).toBeLessThan(CHARACTER_HEIGHT * 1.35)
      // vũ khí nằm trong xương tay, đúng số món của class
      let held = 0
      ch.root.traverse((o) => {
        if (o.name.startsWith('handslot')) held += o.children.length
      })
      expect(held).toBe(WEAPON_MOUNTS[kind].length)
      ch.setWeapon(null)
      ch.dispose()
    }
  })

  it('animator crossfades by priority and returns to locomotion after one-shots', () => {
    const ch = createCharacter(prepareScene(models.Rogue!.scene, scale), clips, weapons)
    const a = ch.animator
    a.setMotion(0)
    expect(a.state).toBe('idle')
    a.setMotion(3)
    expect(a.state).toBe('walk')
    a.setMotion(6, true)
    expect(a.state).toBe('run')
    a.play('attack')
    expect(a.state).toBe('attack')
    a.play('interact') // thấp hơn đòn đánh: bỏ qua
    expect(a.state).toBe('attack')
    a.play('hit')
    expect(a.state).toBe('hit')
    for (let i = 0; i < 120; i++) a.update(1 / 60) // Hit_A 0.67 s
    expect(a.state).toBe('run')
    a.play('death')
    for (let i = 0; i < 120; i++) a.update(1 / 60)
    expect(a.state).toBe('death') // giữ khung cuối
    a.revive()
    expect(a.state).toBe('run')
    ch.dispose()
  })

  it('survives dispose + restart (React StrictMode remounts effects)', () => {
    const ch = createCharacter(prepareScene(models.Knight!.scene, scale), clips, weapons)
    ch.animator.restart()
    ch.dispose()
    ch.animator.restart()
    ch.animator.setMotion(3)
    ch.animator.update(0.1)
    expect(ch.animator.state).toBe('walk')
    ch.dispose()
  })

  it('two NPCs of the same model animate independently', () => {
    const p = prepareScene(models.Barbarian!.scene, scale)
    const a = createCharacter(p, clips, weapons, { npc: true })
    const b = createCharacter(p, clips, weapons, { npc: true })
    a.animator.update(0.3)
    b.animator.update(0.3)
    const hips = (c: typeof a) => c.root.getObjectByName('hips')!.quaternion.toArray().join()
    expect(hips(a)).not.toBe(hips(b))
  })

  it('every town NPC uses a model that exists', () => {
    for (const n of NPCS) expect(models[n.model], n.id).toBeDefined()
  })
})
