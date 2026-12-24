import { use, useEffect, useMemo } from 'react'
import { createCharacter, loadClips, loadWeaponSet, prepareModel, type CharacterInstance, type WeaponKind } from './characterLoader'
import type { ModelId } from './kaykitAssets'

/*
 * Một nhân vật KayKit cho component R3F. Dùng Suspense (promise trong cache nên ổn định giữa các lần render).
 * Gỡ component thì dừng mixer; geometry / texture dùng chung trong cache không bị giải phóng.
 */

const ALL_WEAPONS: WeaponKind[] = ['sword', 'bow', 'staff']
const weaponSet = new Map<string, ReturnType<typeof loadWeaponSet>>()
function weaponsFor(kinds: WeaponKind[]) {
  const key = kinds.join(',')
  let p = weaponSet.get(key)
  if (!p) {
    p = loadWeaponSet(kinds)
    p.catch(() => weaponSet.delete(key))
    weaponSet.set(key, p)
  }
  return p
}

export function useCharacter(model: ModelId, opts: { weapons?: boolean; npc?: boolean } = {}): CharacterInstance {
  const prepared = use(prepareModel(model))
  const clips = use(loadClips())
  const weapons = use(weaponsFor(opts.weapons ? ALL_WEAPONS : []))
  const npc = !!opts.npc
  const inst = useMemo(() => createCharacter(prepared, clips, weapons, { npc }), [prepared, clips, weapons, npc])
  useEffect(() => {
    inst.animator.restart()
    return () => inst.dispose()
  }, [inst])
  return inst
}
