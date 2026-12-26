import { cityOf } from '../../data/cities'
import { NPCS, PLAZA } from '../../data/town'
import { useRpg } from '../../systems/rpgStore'
import { travelTo } from '../travel'

/** Về thành: quán trọ (gục ngã) hoặc quảng trường (cuộn về thành) */
export function goHome(to: 'inn' | 'plaza') {
  const name = cityOf(useRpg.getState().game.city).name
  if (to === 'plaza') return travelTo('town', { x: PLAZA.cx, z: PLAZA.cz - 8, facing: Math.PI }, name)
  const inn = NPCS.find((n) => n.service === 'inn')!
  travelTo('town', { x: inn.talk.x, z: inn.talk.z, facing: 0 }, 'Carried back to the inn…')
}
