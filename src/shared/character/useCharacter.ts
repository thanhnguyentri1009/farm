import { useEffect, useMemo } from 'react'
import { createCharacter, type CharacterInstance, type LookId } from './characterLoader'

/*
 * Một nhân vật tự dựng cho component R3F. Dựng đồng bộ (geometry mỗi ngoại hình cache sẵn), không cần Suspense.
 * Gỡ component thì dừng mixer; geometry / vật liệu thân dùng chung không bị giải phóng.
 */

export function useCharacter(look: LookId, opts: { npc?: boolean } = {}): CharacterInstance {
  const npc = !!opts.npc
  const inst = useMemo(() => createCharacter(look, { npc }), [look, npc])
  useEffect(() => {
    inst.animator.restart()
    return () => inst.dispose()
  }, [inst])
  return inst
}
