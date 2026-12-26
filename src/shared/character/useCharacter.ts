import { use, useEffect, useMemo } from 'react'
import { createCharacter, type CharacterInstance, type LookId } from './characterLoader'
import { loadHero } from './hero/heroModel'

/*
 * Một nhân vật cho component R3F. Treo Suspense tới khi model nạp xong
 * (thường đã nạp sẵn ở màn hình tải nên không chờ).
 * Gỡ component thì dừng mixer; geometry / vật liệu thân dùng chung không bị giải phóng.
 */

export function useCharacter(look: LookId, opts: { npc?: boolean } = {}): CharacterInstance {
  const npc = !!opts.npc
  use(loadHero(look))
  const inst = useMemo(() => createCharacter(look, { npc }), [look, npc])
  useEffect(() => {
    inst.animator.restart()
    return () => inst.dispose()
  }, [inst])
  return inst
}
