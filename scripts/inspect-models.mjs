// Kiểm kê model glTF/GLB: mesh, xương, animation (tên + thời lượng). Đọc thẳng JSON của file, không cần three.
// Dùng: node scripts/inspect-models.mjs <file hoặc thư mục>... [--json]
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

function readGltf(path) {
  const buf = readFileSync(path)
  if (extname(path).toLowerCase() === '.gltf') return JSON.parse(buf.toString('utf8'))
  // GLB: header 12 byte, chunk đầu là JSON
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB')
  const len = buf.readUInt32LE(12)
  return JSON.parse(buf.subarray(20, 20 + len).toString('utf8'))
}

function inspect(path) {
  const g = readGltf(path)
  const nodes = g.nodes ?? []
  const joints = new Set((g.skins ?? []).flatMap((s) => s.joints))
  const meshNodes = nodes.filter((n) => n.mesh !== undefined).map((n) => n.name)
  const animations = (g.animations ?? []).map((a) => {
    let dur = 0
    for (const s of a.samplers) dur = Math.max(dur, g.accessors[s.input].max?.[0] ?? 0)
    return { name: a.name, seconds: Math.round(dur * 100) / 100 }
  })
  return { file: path, meshes: meshNodes, bones: [...joints].map((i) => nodes[i].name), animations }
}

const files = []
const walk = (p) => {
  if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(join(p, f))
  else if (/\.(glb|gltf)$/i.test(p)) files.push(p)
}
const args = process.argv.slice(2).filter((a) => a !== '--json')
for (const a of args) walk(a)
const out = files.sort().map(inspect)
if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 2))
else
  for (const m of out) {
    console.log(`\n## ${m.file}`)
    console.log(`meshes (${m.meshes.length}): ${m.meshes.join(', ') || '—'}`)
    console.log(`bones (${m.bones.length}): ${m.bones.join(', ') || '—'}`)
    console.log(`animations (${m.animations.length}): ${m.animations.map((x) => `${x.name} ${x.seconds}s`).join(', ') || '—'}`)
  }
