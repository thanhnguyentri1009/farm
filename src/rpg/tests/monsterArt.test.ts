/// <reference types="node" />
// @vitest-environment node
import { readFileSync, existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MONSTERS } from '../data/monsters'

/** Đọc danh sách animation của file glTF / GLB mà không cần WebGL */
function animations(file: string): string[] {
  const buf = readFileSync(file)
  const json = file.endsWith('.glb') ? JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12))) : JSON.parse(buf.toString('utf8'))
  return (json.animations ?? []).map((a: { name: string }) => a.name.split('|').pop())
}
const disk = (url: string) => `public${url.replace(/^\/+/, '/')}`

describe('monster models', () => {
  it('every monster has a rigged model whose file exists and has every clip the game plays', async () => {
    const { MONSTER_ART } = await import('../entities/monsterRig')
    const NEED: Record<string, string[]> = {
      big: ['Idle', 'Walk', 'Run', 'Punch', 'HitReact', 'Death'],
      blob: ['Idle', 'Walk', 'Bite_Front', 'HitRecieve', 'Death'],
      flying: ['Flying_Idle', 'Fast_Flying', 'Headbutt', 'HitReact', 'Death'],
      animal: ['Idle', 'Walk', 'Gallop', 'Attack', 'Idle_HitReact_Left', 'Death'],
    }
    // quái hầm ngục mới dựng hình riêng bằng instancing, không dùng model xương
    for (const id of Object.keys(MONSTERS).filter((k) => !MONSTERS[k].lair)) {
      const art = MONSTER_ART[id]
      expect(art, id).toBeDefined()
      expect(existsSync(disk(art.url)), art.url).toBe(true)
      if (art.pack === 'skeleton') continue // xương KayKit dùng clip Rig_Medium riêng (kiểm tra dưới)
      const have = animations(disk(art.url))
      for (const c of [...NEED[art.pack], ...(art.attack ? [art.attack] : [])]) expect(have, `${id} ${c}`).toContain(c)
    }
    const rig = ['General', 'MovementBasic'].flatMap((n) => animations(`public/assets/models/skeletons/kaykit_skeletons/Animations/gltf/Rig_Medium/Rig_Medium_${n}.glb`))
    for (const c of ['Idle_A', 'Walking_A', 'Running_A', 'Throw', 'Hit_A', 'Death_A']) expect(rig).toContain(c)
  })
})
