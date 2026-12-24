import { GUILD, guildWorld } from '../../shared/guild/layout'
import { INN_HOUSE, LOT, LOTS, MARKET_RECT, NPCS, PLAZA_RECT, SERVICES, STORAGE_HOUSE, STREET_RECT, WALLS_RECT, lotPlacement, type Rect } from '../data/town'

/*
 * Lớp bản đồ cho bản đồ nhỏ / lớn. Mỗi scene đặt nhà cung cấp của mình (setMapProvider) khi mount.
 */

export type MapLayer = {
  rects: (Rect & { color: string })[]
  points: { x: number; z: number; color: string; r?: number; label?: string }[]
  cx: number
  cz: number
  w: number
  h: number
}

const box = (cx: number, cz: number, hw: number, hd: number, color: string) => ({ x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd, color })

/** Bản đồ thị trấn (bố cục giống nhau ở mọi thành phố) */
export function townLayer(): MapLayer {
  const g0 = guildWorld(-GUILD.hx, -GUILD.hz)
  const g1 = guildWorld(14, GUILD.hz)
  return {
    rects: [
      { ...WALLS_RECT, color: '#4d6b3a' },
      { ...MARKET_RECT, color: '#8f8576' },
      { ...STREET_RECT, color: '#a39887' },
      { ...PLAZA_RECT, color: '#a49a8a' },
      { x0: Math.min(g0.x, g1.x), x1: Math.max(g0.x, g1.x), z0: Math.min(g0.z, g1.z), z1: Math.max(g0.z, g1.z), color: '#2f4858' },
      ...LOTS.map((l) => {
        const p = lotPlacement(l)
        return box(p.x, p.z, LOT.d / 2, LOT.w / 2, SERVICES[l.service].color)
      }),
      box(STORAGE_HOUSE.x, STORAGE_HOUSE.z, STORAGE_HOUSE.d / 2, STORAGE_HOUSE.w / 2, SERVICES.storage.color),
      box(INN_HOUSE.x, INN_HOUSE.z, INN_HOUSE.d / 2, INN_HOUSE.w / 2, SERVICES.inn.color),
    ],
    points: NPCS.map((n) => ({ x: n.x, z: n.z, color: '#ffe9a8', r: 2.5, label: n.service ? SERVICES[n.service].name : n.role })),
    cx: (WALLS_RECT.x0 + WALLS_RECT.x1) / 2,
    cz: (WALLS_RECT.z0 + WALLS_RECT.z1) / 2,
    w: WALLS_RECT.x1 - WALLS_RECT.x0 + 10,
    h: WALLS_RECT.z1 - WALLS_RECT.z0 + 10,
  }
}

let provider: () => MapLayer = townLayer
export const setMapProvider = (p: () => MapLayer) => {
  provider = p
}
export const mapLayers = () => provider()
