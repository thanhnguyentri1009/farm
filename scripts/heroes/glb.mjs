/* Ghi GLB: một SkinnedMesh, đỉnh nén số nguyên (KHR_mesh_quantization), xương gốc không xoay, ma trận nghịch đảo riêng. */
export function writeGlb({ mesh, bones, inverse, extras }) {
  const n = mesh.pos.length
  const lo = [0, 1, 2].map((k) => Math.min(...mesh.pos.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...mesh.pos.map((p) => p[k])))
  const chunks = [], views = [], acc = []
  let off = 0
  const put = (buf, target, stride) => { const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad } views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target ? { target } : {}), ...(stride ? { byteStride: stride } : {}) }); chunks.push(buf); off += buf.length; return views.length - 1 }
  const pos = Buffer.alloc(n * 12), nor = Buffer.alloc(n * 4), uv = Buffer.alloc(n * 4), jo = Buffer.alloc(n * 4), we = Buffer.alloc(n * 4)
  const at = Object.fromEntries(bones.map((b, i) => [b.name, i]))
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { pos.writeFloatLE(mesh.pos[i][k], i * 12 + k * 4); nor.writeInt8(Math.round(Math.max(-1, Math.min(1, mesh.nor[i][k])) * 127), i * 4 + k) }
    for (let k = 0; k < 2; k++) uv.writeUInt16LE(Math.round(Math.max(0, Math.min(1, mesh.uv[i][k])) * 65535), i * 4 + k * 2)
    let left = 255
    mesh.w[i].forEach(([b, x], k) => { if (at[b] === undefined) throw new Error(`xương ${b}`); const q = k === mesh.w[i].length - 1 ? left : Math.min(left, Math.round(x * 255)); left -= q; jo[i * 4 + k] = at[b]; we[i * 4 + k] = q })
  }
  const idx = Buffer.alloc(mesh.idx.length * (n > 65535 ? 4 : 2))
  mesh.idx.forEach((x, i) => (n > 65535 ? idx.writeUInt32LE(x, i * 4) : idx.writeUInt16LE(x, i * 2)))
  const A = (bufferView, componentType, count, type, more = {}) => acc.push({ bufferView, componentType, count, type, ...more }) - 1
  const attributes = {
    POSITION: A(put(pos, 34962, 12), 5126, n, 'VEC3', { min: lo, max: hi }),
    NORMAL: A(put(nor, 34962, 4), 5120, n, 'VEC3', { normalized: true }),
    TEXCOORD_0: A(put(uv, 34962, 4), 5123, n, 'VEC2', { normalized: true }),
    JOINTS_0: A(put(jo, 34962, 4), 5121, n, 'VEC4'),
    WEIGHTS_0: A(put(we, 34962, 4), 5121, n, 'VEC4', { normalized: true }),
  }
  const indices = A(put(idx, 34963), n > 65535 ? 5125 : 5123, mesh.idx.length, 'SCALAR')
  const ib = Buffer.alloc(bones.length * 64)
  inverse.forEach((m, i) => m.elements.forEach((x, k) => ib.writeFloatLE(x, i * 64 + k * 4)))
  const inverseBindMatrices = A(put(ib), 5126, bones.length, 'MAT4')
  const nodes = bones.map((b) => ({ name: b.name, translation: b.t, ...(b.q ? { rotation: b.q } : {}), children: bones.map((c, i) => (c.parent === b.name ? i : -1)).filter((i) => i >= 0) })).map((x) => (x.children.length ? x : (delete x.children, x)))
  nodes.push({ name: 'body', mesh: 0, skin: 0 })
  const json = {
    asset: { version: '2.0', generator: 'scripts/heroes' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'],
    scene: 0, scenes: [{ nodes: [0, nodes.length - 1] }], nodes, meshes: [{ primitives: [{ attributes, indices }], extras }],
    skins: [{ joints: bones.map((_, i) => i), inverseBindMatrices, skeleton: 0 }], accessors: acc, bufferViews: views, buffers: [{ byteLength: off }],
  }
  let j = Buffer.from(JSON.stringify(json)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)])
  let b = Buffer.concat(chunks); b = Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)])
  const head = Buffer.alloc(12), h1 = Buffer.alloc(8), h2 = Buffer.alloc(8)
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + b.length, 8)
  h1.writeUInt32LE(j.length, 0); h1.write('JSON', 4); h2.writeUInt32LE(b.length, 0); h2.write('BIN\0', 4)
  return Buffer.concat([head, h1, j, h2, b])
}
