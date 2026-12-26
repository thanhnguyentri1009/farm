import { ORES, TIER, itemDef, type OreId, type PotionArt } from '../data/items'
import { Glyph } from './Glyph'

/*
 * Biểu tượng món đồ (cỡ theo font-size): thuốc vẽ riêng để phân biệt màu và cỡ bình, món khác lấy nét vẽ ở glyphs.ts.
 * Trang bị, quặng và thỏi tô theo màu kim loại của bậc.
 */

const POTION_COLORS: Record<PotionArt['color'], { liquid: string; deep: string }> = {
  red: { liquid: '#e2453a', deep: '#8f1f1a' },
  blue: { liquid: '#3f7de0', deep: '#1d3f8a' },
}

/** bình nhỏ / vừa / lớn: thân to dần để nhìn là phân biệt được */
const BODY_R = { s: 6.2, m: 7, l: 7.8 } as const

function PotionSvg({ art }: { art: PotionArt }) {
  const c = POTION_COLORS[art.color]
  const r = BODY_R[art.size]
  const cy = 15.5
  const level = cy - r * 0.25 // mặt nước hơi dưới tâm bình
  const id = `pot-${art.color}-${art.size}`
  return (
    <svg className="rpg-item-svg" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden>
      <defs>
        <clipPath id={`${id}-in`}>
          <circle cx="12" cy={cy} r={r - 0.9} />
        </clipPath>
      </defs>
      {/* nút bần + cổ bình */}
      <rect x="9.6" y="1.6" width="4.8" height="3.2" rx="0.9" fill="#a8703e" stroke="#5a3a1c" strokeWidth="0.8" />
      <path d={`M10 4.6h4v${cy - r - 3.6}l0.4 0.6h-4.8l0.4-0.6z`} fill="#dbe9f0" stroke="#3d4b55" strokeWidth="0.9" strokeLinejoin="round" />
      {/* thân bình: thuỷ tinh + nước thuốc + vệt sáng */}
      <circle cx="12" cy={cy} r={r} fill="#dbe9f0" fillOpacity="0.55" stroke="#3d4b55" strokeWidth="1" />
      <g clipPath={`url(#${id}-in)`}>
        <rect x="0" y={level} width="24" height="24" fill={c.liquid} />
        <rect x="0" y={cy + r * 0.45} width="24" height="24" fill={c.deep} opacity="0.55" />
        <rect x="0" y={level} width="24" height="0.9" fill="#fff" opacity="0.35" />
      </g>
      <path d={`M${12 - r * 0.55} ${cy - r * 0.35}a${r * 0.7} ${r * 0.7} 0 0 1 ${r * 0.45} -${r * 0.4}`} fill="none" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" opacity="0.85" />
    </svg>
  )
}

export function ItemIcon({ id }: { id: string }) {
  const d = itemDef(id)
  if (d.art) return <PotionSvg art={d.art} />
  const ore = /^(?:ore|ingot)-(.+)$/.exec(id)?.[1] as OreId | undefined
  // than gần như đen, tô màu thật thì chìm vào ô tối
  const tint = d.tier ? TIER[d.tier].color : ore && ore !== 'coal' ? ORES[ore]?.color : undefined
  return <Glyph icon={d.icon} tint={tint} />
}
