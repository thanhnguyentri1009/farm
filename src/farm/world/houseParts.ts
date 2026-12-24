import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { board } from '../../shared/engine/meshUtils'
import { smoothstep } from './terrain'
import { mulberry32 } from '../../shared/engine/random'

/** Ô trống trên tường (cửa sổ, cửa đi) trong hệ toạ độ của bức tường: x dọc tường, y từ sàn lên */
export type Opening = { x0: number; x1: number; y0: number; y1: number }

/** Tô cả hình một màu (dùng làm "AO" giả và khác màu nhẹ giữa các tấm/viên) */
function shade(g: THREE.BufferGeometry, r: number, gr = r, b = r) {
  const n = g.attributes.position.count
  const c = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    c[i * 3] = r
    c[i * 3 + 1] = gr
    c[i * 3 + 2] = b
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}

function merge(list: THREE.BufferGeometry[]) {
  const g = mergeGeometries(list)!
  list.forEach((x) => x.dispose())
  return g
}

const BOARD_H = 0.2 // chiều cao một tấm ván ốp
const EXPOSE = 0.165 // phần ván lộ ra (phần còn lại bị tấm trên đè lên)

/**
 * Tường ốp ván ngang chồng mí (lap siding), dựng thật từng tấm: mỗi tấm hơi nghiêng để mép dưới nhô ra
 * tạo bóng đổ lên tấm bên dưới; tấm dài được cắt thành nhiều đoạn có mối nối; chừa ô cửa.
 * Tường nằm trong mặt phẳng z = 0, mặt ngoài hướng +z, rộng `width` (căn giữa x = 0), từ y0 tới y1.
 * `gable` = { eave, ridge }: phần trên eave thu hẹp dần thành đầu hồi tam giác.
 */
export function lapSiding(opts: { width: number; y0: number; y1: number; gable?: { eave: number; ridge: number }; openings: Opening[]; seed: number }) {
  const { width, y0, y1, gable, openings } = opts
  const rand = mulberry32(opts.seed)
  const parts: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4()
  const rot = new THREE.Matrix4().makeRotationX(-0.09)
  const top = gable ? gable.ridge : y1
  const widthAt = (y: number) => (gable && y > gable.eave ? (width * (gable.ridge - y)) / (gable.ridge - gable.eave) : width)

  for (let y = y0; y < top - 0.05; y += EXPOSE) {
    const w = widthAt(Math.min(top, y + BOARD_H))
    if (w < 0.1) break
    // đoạn ngang của hàng ván này sau khi trừ các ô cửa
    let segs: [number, number][] = [[-w / 2, w / 2]]
    for (const o of openings) {
      if (o.y1 <= y || o.y0 >= y + BOARD_H) continue
      segs = segs.flatMap(([a, b]) => {
        const out: [number, number][] = []
        if (o.x0 > a) out.push([a, Math.min(b, o.x0)])
        if (o.x1 < b) out.push([Math.max(a, o.x1), b])
        return out.filter(([p, q]) => q - p > 0.02)
      })
    }
    // tối dần sát chân tường và dưới mái hiên (giả bóng khuất)
    const eave = gable ? gable.eave : y1
    const ao = (0.72 + 0.28 * smoothstep(y0, y0 + 0.6, y)) * (1 - (gable ? 0 : 0.3 * smoothstep(eave - 0.6, eave, y)))
    for (const [a, b] of segs) {
      // cắt thành từng tấm dài 1.6–3.2 m
      let s = a
      while (s < b - 0.01) {
        const e = Math.min(b, s + 1.6 + rand() * 1.6)
        const len = e - s - (e < b ? 0.005 : 0)
        const g = board(len, BOARD_H, 0.022, 'x', 2)
        const v = ao * (0.86 + rand() * 0.16)
        shade(g, v, v * (0.97 + rand() * 0.04), v * (0.93 + rand() * 0.06))
        m.makeTranslation(s + len / 2, y + BOARD_H / 2, 0.018).multiply(rot)
        g.applyMatrix4(m)
        parts.push(g)
        s = e
      }
    }
  }
  return merge(parts)
}

/** Làm méo nhẹ đỉnh của một viên đá (theo vị trí, để các mặt vẫn khít nhau) */
function roughen(g: THREE.BufferGeometry, amount: number, seed: number) {
  const p = g.attributes.position as THREE.BufferAttribute
  const h = (x: number) => {
    const s = Math.sin(x * 127.1 + seed * 311.7) * 43758.5453
    return s - Math.floor(s) - 0.5
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const k = h(x * 3.1 + y * 7.3 + z * 5.7)
    p.setXYZ(i, x * (1 + k * amount), y * (1 + h(x + y * 2.3 + z) * amount), z + Math.abs(k) * amount * 0.1)
  }
  g.computeVertexNormals()
}

/**
 * Tường đá hộc xếp từng viên: các hàng cao thấp khác nhau, viên to nhỏ, màu xám ấm khác nhau, nhô ra lồi lõm.
 * Mặt tường ở z = 0 hướng +z, dài `len` (căn giữa), từ y = 0 lên `height`. Trả về đá và lớp vữa phía sau.
 */
export function stoneWall(len: number, height: number, seed: number, depth = 0.14) {
  const rand = mulberry32(seed)
  const stones: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  let y = 0
  while (y < height - 0.04) {
    const ch = Math.min(height - y, 0.1 + rand() * 0.16)
    let x = -len / 2 - rand() * 0.15
    while (x < len / 2) {
      const sw = Math.min(len / 2 - x, 0.14 + rand() * 0.4)
      if (sw > 0.05) {
        const w = Math.max(0.04, sw - 0.02 - rand() * 0.015)
        const h = Math.max(0.04, (ch - 0.02) * (0.7 + rand() * 0.3))
        const d = depth * (0.75 + rand() * 0.35)
        const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h) * 0.18)
        roughen(g, 0.2, rand() * 100)
        // ảnh vân đá: mỗi viên lấy một vùng khác nhau trên ảnh
        const uv = g.attributes.uv as THREE.BufferAttribute
        const ou = rand()
        const ov = rand()
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 0.8 + ou, uv.getY(i) * h * 0.8 + ov)
        const v = 0.5 + rand() * 0.5
        const warm = (rand() - 0.4) * 0.12
        shade(g, v * (1 + warm), v, v * (1 - warm * 0.5))
        e.set((rand() - 0.5) * 0.08, (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.08)
        m.compose(new THREE.Vector3(x + sw / 2, y + ch / 2 + (rand() - 0.5) * 0.02, d / 2 - depth * 0.35 + rand() * 0.02), q.setFromEuler(e), new THREE.Vector3(1, 1, 1))
        g.applyMatrix4(m)
        stones.push(g)
      }
      x += sw
    }
    y += ch
  }
  const mortar = board(len, height, depth * 0.6, 'x', 1.2, false)
  mortar.translate(0, height / 2, 0)
  return { stones: merge(stones.map((g) => g.toNonIndexed())), mortar }
}

/**
 * Mái ngói ống (ngói âm dương): hàng ngói ngửa (lòng máng) xen hàng ngói úp phủ lên khe.
 * Hệ toạ độ của mặt mái: x dọc nóc, z xuôi dốc (từ nóc xuống mép mái), y vuông góc mặt mái; mặt mái ở y = 0.
 * Trả về ma trận + màu của từng viên cho InstancedMesh.
 */
export const TILE_LEN = 0.42
const TILE_STEP = 0.32
const PAN_R = 0.1
const CAP_R = 0.062

/** Một viên ngói hình nửa ống, hơi thon về đầu trên. Trục dọc theo z, lưng cong lên +y. */
export function tileGeometry(r: number) {
  const g = new THREE.CylinderGeometry(r * 0.88, r, TILE_LEN, 9, 1, true, -Math.PI / 2, Math.PI)
  g.rotateX(-Math.PI / 2)
  return g
}

export function tileLayout(width: number, slopeLen: number, seed: number) {
  const rand = mulberry32(seed)
  const pans: THREE.Matrix4[] = []
  const caps: THREE.Matrix4[] = []
  const panColors: THREE.Color[] = []
  const capColors: THREE.Color[] = []
  const cols = Math.floor(width / (PAN_R * 2.2))
  const x0 = -(cols * PAN_R * 2.2) / 2
  const rows = Math.ceil((slopeLen - TILE_LEN) / TILE_STEP) + 1
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const clay = (v: number) => {
    const c = new THREE.Color().setHSL(0.03 + rand() * 0.03, 0.45 + rand() * 0.2, 0.2 + rand() * 0.12)
    return c.multiplyScalar(v)
  }
  for (let r = 0; r < rows; r++) {
    // hàng trên cùng ở sát nóc, hàng dưới cùng thò ra mép mái
    const z = -slopeLen / 2 + TILE_LEN / 2 + r * TILE_STEP
    const age = 0.8 + 0.2 * (r / rows) // gần nóc tối hơn một chút (rêu, bụi)
    for (let c = 0; c < cols; c++) {
      const x = x0 + PAN_R * 1.1 + c * PAN_R * 2.2
      // ngói ngửa: lật úp hình nửa ống để lòng máng hướng lên
      e.set(-0.05 + (rand() - 0.5) * 0.03, (rand() - 0.5) * 0.03, Math.PI + (rand() - 0.5) * 0.03)
      pans.push(new THREE.Matrix4().compose(new THREE.Vector3(x, PAN_R + 0.005, z), q.setFromEuler(e), new THREE.Vector3(1, 1, 1)))
      panColors.push(clay(age * 0.85))
      // ngói úp phủ khe giữa hai hàng ngửa
      if (c < cols - 1) {
        e.set(-0.06 + (rand() - 0.5) * 0.04, (rand() - 0.5) * 0.04, (rand() - 0.5) * 0.04)
        caps.push(new THREE.Matrix4().compose(new THREE.Vector3(x + PAN_R * 1.1, PAN_R + 0.03, z + 0.01), q.setFromEuler(e), new THREE.Vector3(1, 1, 1)))
        capColors.push(clay(age))
      }
    }
  }
  return { pans, caps, panColors, capColors }
}

export { PAN_R, CAP_R }
