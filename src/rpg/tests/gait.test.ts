import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { CharacterAnimator } from '../../shared/character/CharacterAnimator'
import { heroClips, readHeroClips } from '../../shared/character/hero/heroClips'
import { makeHeroBones } from '../../shared/character/hero/heroModel'
import { BodyLean } from '../../shared/character/rig/bodyLean'
import { FootPlant } from '../../shared/character/rig/footPlant'

const DIR = 'public/assets/models/heroes'
const file = readFileSync(`${DIR}/clips.bin`)
const moves = readHeroClips(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)

function warrior() {
  const b = readFileSync(`${DIR}/warrior.glb`)
  const g = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as { nodes: { name: string; translation?: number[]; rotation?: number[]; children?: number[] }[]; skins: { joints: number[] }[] }
  const joints = g.skins[0].joints
  const make = () => makeHeroBones(joints.map((n) => ({
    name: g.nodes[n].name,
    parent: joints.findIndex((p) => g.nodes[p].children?.includes(n)),
    pos: new THREE.Vector3(...(g.nodes[n].translation ?? [0, 0, 0])),
    quat: new THREE.Quaternion(...(g.nodes[n].rotation ?? [0, 0, 0, 1])),
  })))
  const root = new THREE.Group()
  const bones = make()
  root.add(bones[0])
  root.updateMatrixWorld(true)
  const find = (n: string) => bones.find((x) => x.name === n)!
  const at = (n: string) => find(n).getWorldPosition(new THREE.Vector3())
  const leg = at('thighL').y - at('footL').y
  const clips = heroClips(moves, { hips: at('hips').toArray(), shoulderY: at('upperArmL').y, make }, leg, { robe: false })
  const stride = { walk: moves.clips.stroll.speed! * leg, jog: moves.clips.jog.speed! * leg, run: moves.clips.run.speed! * leg }
  return { root, find, at, clips, stride }
}

describe('player gaits', () => {
  it('the planted foot stays put on the ground at game speed', () => {
    const { root, at, clips, stride } = warrior()
    for (const [name, speed] of Object.entries(stride)) {
      const mixer = new THREE.AnimationMixer(root)
      mixer.clipAction(clips.get(name)!).play()
      const T = clips.get(name)!.duration
      const dt = T / 60
      const slips: number[] = []
      let prev: THREE.Vector3 | null = null
      // pha giữa lúc chân trái trụ: mũi chân phải lùi đúng bằng tốc độ tiến
      for (let i = 0; i <= (name === 'run' ? 11 : 15); i++) {
        mixer.setTime(i * dt)
        root.updateMatrixWorld(true)
        const p = at('toeL')
        if (prev && i > 3) slips.push(Math.abs((prev.z - p.z) / dt - speed))
        prev = p
      }
      expect(Math.max(...slips), name).toBeLessThan(speed * 0.2)
      mixer.stopAllAction()
    }
  })

  it('arms swing opposite to the legs, also with a sword in hand', () => {
    const { root, at, clips } = warrior()
    for (const name of ['walk', 'jog', 'run', 'walk_sword', 'jog_sword', 'run_sword']) {
      const mixer = new THREE.AnimationMixer(root)
      mixer.clipAction(clips.get(name)!).play()
      const T = clips.get(name)!.duration
      const hand: number[] = []
      let together = 0
      for (let i = 0; i < 24; i++) {
        mixer.setTime((i / 24) * T)
        root.updateMatrixWorld(true)
        const h = at('handR').z - at('upperArmR').z
        hand.push(h)
        together += (at('footR').z - at('footL').z) * h
      }
      expect(Math.max(...hand) - Math.min(...hand), `${name} swing`).toBeGreaterThan(0.12)
      expect(together, `${name} opposition`).toBeLessThan(0)
      mixer.stopAllAction()
    }
  })

  it('changing pace keeps the step phase', () => {
    const { root, clips, stride } = warrior()
    const a = new CharacterAnimator(root, clips, { stride })
    a.setMotion(3.25)
    for (let i = 0; i < 25; i++) a.update(1 / 60)
    expect(a.clipName).toBe('jog')
    const phase = a.clipTime / clips.get('jog')!.duration
    a.setMotion(6.5)
    expect(a.clipName).toBe('run')
    expect(a.clipTime / clips.get('run')!.duration).toBeCloseTo(phase, 2)
    a.setMotion(1.6)
    expect(a.clipName).toBe('walk')
  })

  it('feet follow a slope, and the pose is restored before the next frame', () => {
    const { root, find, at, clips } = warrior()
    const mixer = new THREE.AnimationMixer(root)
    mixer.clipAction(clips.get('idle')!).play()
    mixer.setTime(0)
    root.updateMatrixWorld(true)
    const flat = ['footL', 'footR'].map((n) => at(n).y)
    const thigh = find('thighL').quaternion.clone()
    const plant = new FootPlant(find, root)
    const floor = (x: number) => x * 0.5
    for (let i = 0; i < 60; i++) {
      plant.undo()
      plant.step(1 / 60, floor, true)
    }
    root.updateMatrixWorld(true)
    ;['footL', 'footR'].forEach((n, i) => {
      const p = at(n)
      expect(p.y - floor(p.x), n).toBeCloseTo(flat[i], 1)
    })
    plant.undo()
    expect(find('thighL').quaternion.angleTo(thigh)).toBeLessThan(1e-3)
  })
})

describe('body lean', () => {
  it('never tips sideways while the view turns, only forward when speeding up', () => {
    const root = new THREE.Group()
    const body = new THREE.Group()
    root.add(body)
    const lean = new BodyLean(root, body)
    let pitch = 0
    for (let i = 0; i < 120; i++) {
      const v = Math.min(6.5, i * 0.4)
      root.rotation.y += 0.08
      root.position.x += (Math.sin(root.rotation.y) * v) / 60
      root.position.z += (Math.cos(root.rotation.y) * v) / 60
      lean.step(1 / 60)
      pitch = Math.max(pitch, body.rotation.x)
      expect(body.rotation.z).toBe(0)
    }
    expect(pitch).toBeGreaterThan(0.02)
  })
})
