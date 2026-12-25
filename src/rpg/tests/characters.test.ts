import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createCharacter, lookGeometry } from '../../shared/character/characterLoader'
import { CHARACTER_ANIMATIONS } from '../../shared/character/characterAnimations'
import { BOW_DRAW, rigClips } from '../../shared/character/rig/clips'
import { BONE_NAMES } from '../../shared/character/rig/skeleton'
import { LOOKS, type LookId } from '../../shared/character/rig/looks'
import { CLASSES } from '../data/classes'
import { NPCS } from '../data/town'

/*
 * Nhân vật tự dựng: geometry hợp lệ (trọng số xương, chỉ số), chiều cao, đủ clip, gắn vũ khí,
 * và animation đi / chạy giữ chân chạm đất (không trôi lơ lửng, không lún).
 */

const IDS = Object.keys(LOOKS) as LookId[]

const v = new THREE.Vector3()
/** Đặt clip ở thời điểm t rồi đọc vị trí thế giới của xương */
function poseAt(ch: ReturnType<typeof createCharacter>, clip: string, t: number, bone: string) {
  const mixer = new THREE.AnimationMixer(ch.model)
  const a = mixer.clipAction(rigClips().get(clip)!)
  a.play()
  mixer.setTime(t)
  ch.root.updateMatrixWorld(true)
  const b = ch.model.getObjectByName(bone)!
  b.getWorldPosition(v)
  mixer.stopAllAction()
  return v.clone()
}

describe('custom characters', () => {
  it('every look builds valid, light geometry', () => {
    for (const id of IDS) {
      const g = lookGeometry(id)
      const n = g.getAttribute('position').count
      const sw = g.getAttribute('skinWeight')
      const si = g.getAttribute('skinIndex')
      expect(g.getAttribute('color').count).toBe(n)
      expect(g.getAttribute('aPbr').count).toBe(n)
      for (let i = 0; i < n; i++) {
        const sum = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)
        expect(Math.abs(sum - 1), `${id} weight ${i}`).toBeLessThan(1e-4)
        expect(si.getX(i)).toBeLessThan(BONE_NAMES.length)
      }
      const idx = g.getIndex()!
      for (let i = 0; i < idx.count; i++) expect(idx.getX(i)).toBeLessThan(n)
      expect(idx.count / 3, `${id} triangles`).toBeLessThan(12000)
      g.computeBoundingBox()
      const h = g.boundingBox!.max.y
      expect(h, `${id} height`).toBeGreaterThan(1.55)
      // mũ phù thủy nhọn của Triệu hồi sư cao hơn đầu ~0.35 m
      expect(h, `${id} height`).toBeLessThan(LOOKS[id].head === 'wizard' ? 2.15 : 1.8)
      expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.001)
    }
  }, 20000) // dựng geometry cho cả 7 ngoại hình

  it('has a clip for every state and every track targets a real bone', () => {
    const clips = rigClips()
    for (const spec of Object.values(CHARACTER_ANIMATIONS)) expect(clips.has(spec.clip), spec.clip).toBe(true)
    for (const name of ['attack_sword', 'attack_bow', 'attack_staff', 'attack_pick', 'idle_sword', 'idle_staff']) expect(clips.has(name), name).toBe(true)
    for (const c of clips.values()) for (const t of c.tracks) expect(BONE_NAMES, t.name).toContain(t.name.split('.')[0])
  })

  it('classes and town NPCs use existing looks', () => {
    for (const c of Object.values(CLASSES)) expect(IDS).toContain(c.modelId)
    for (const n of NPCS) expect(IDS).toContain(n.model)
  })

  it('attaches weapons to the hands and puts the whole weapon away while holding an item', () => {
    const ch = createCharacter('warrior', { weapon: 'sword' })
    const right = ch.model.getObjectByName('handslotR')!
    const left = ch.model.getObjectByName('handslotL')!
    expect(right.getObjectByName('sword')).toBeTruthy()
    expect(left.getObjectByName('shield')).toBeTruthy()
    const potion = new THREE.Object3D()
    ch.setHeld(potion)
    expect(right.getObjectByName('sword')!.visible).toBe(false)
    expect(left.getObjectByName('shield')!.visible).toBe(false)
    ch.setHeld(null)
    expect(right.getObjectByName('sword')!.visible).toBe(true)
    ch.setWeapon('bow')
    expect(right.getObjectByName('sword')).toBeUndefined()
    // cung cầm tay phải; cầm món khác thì cung cũng cất đi
    expect(right.getObjectByName('bow')).toBeTruthy()
    expect(left.getObjectByName('bow')).toBeUndefined()
    ch.setHeld(potion)
    // lưới 'bow' nằm trong nhóm BowRig: nhóm ẩn là cả cây cung ẩn
    expect(right.getObjectByName('bow')!.parent!.visible).toBe(false)
  })

  it('plays the attack that matches the held weapon', () => {
    const ch = createCharacter('mage', { weapon: 'staff' })
    ch.setStyle(null)
    ch.animator.play('attack')
    const playing = ch.animator.mixer.existingAction(rigClips().get('attack_staff')!)
    expect(playing?.isRunning()).toBe(true)
  })

  it('walking and running keep a foot on the ground without sinking into it', () => {
    const ch = createCharacter('ranger')
    for (const [clip, maxLift] of [['walk', 0.14], ['run', 0.3]] as const) {
      const T = rigClips().get(clip)!.duration
      for (let i = 0; i < 12; i++) {
        const t = (i / 12) * T
        const l = poseAt(ch, clip, t, 'footL').y
        const r = poseAt(ch, clip, t, 'footR').y
        // khớp cổ chân cao 0.09 m khi đứng
        expect(Math.min(l, r), `${clip} t=${t.toFixed(2)}`).toBeLessThan(maxLift)
        expect(Math.min(l, r), `${clip} t=${t.toFixed(2)}`).toBeGreaterThan(0.03)
      }
    }
  })

  it('keeps walking with the legs while attacking on the move', () => {
    const ch = createCharacter('ranger', { weapon: 'bow' })
    ch.setStyle(null)
    ch.animator.setMotion(3, false)
    ch.animator.update(0.3)
    ch.animator.play('attack')
    const feet: number[] = []
    for (let i = 0; i < 8; i++) {
      ch.animator.update(0.05)
      ch.root.updateMatrixWorld(true)
      feet.push(ch.model.getObjectByName('footL')!.getWorldPosition(new THREE.Vector3()).z)
    }
    // chân vẫn bước (vị trí bàn chân thay đổi rõ) trong khi thân trên đang bắn
    expect(Math.max(...feet) - Math.min(...feet)).toBeGreaterThan(0.1)
    expect(ch.animator.clipName).toBe('attack_bow')
    // tay phải đã giơ cung ra trước ngang vai
    const hand = ch.model.getObjectByName('handR')!.getWorldPosition(new THREE.Vector3())
    expect(hand.y).toBeGreaterThan(1.05)
  })

  it('holds the drawn bow pose while asked, then finishes the shot', () => {
    const ch = createCharacter('ranger', { weapon: 'bow' })
    ch.setStyle(null)
    ch.animator.hold = { name: 'attack_bow', t: BOW_DRAW.hold }
    ch.animator.play('attack')
    for (let i = 0; i < 40; i++) ch.animator.update(0.05)
    expect(ch.animator.clipName).toBe('attack_bow')
    expect(ch.animator.clipTime).toBeCloseTo(BOW_DRAW.hold, 5)
    ch.animator.hold = null
    for (let i = 0; i < 4; i++) ch.animator.update(0.05)
    expect(ch.animator.clipTime).toBeGreaterThan(BOW_DRAW.release)
  })

  it('death ends lying on the ground', () => {
    const ch = createCharacter('warrior')
    const hips = poseAt(ch, 'death', 1.29, 'hips')
    const head = poseAt(ch, 'death', 1.29, 'head')
    expect(hips.y).toBeLessThan(0.3)
    expect(head.y).toBeLessThan(0.4)
  })
})
