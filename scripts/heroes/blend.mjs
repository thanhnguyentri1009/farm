import fs from 'node:fs'
import zlib from 'node:zlib'

/*
 * Đọc file .blend (định dạng tự mô tả: mỗi file mang theo bảng kiểu dữ liệu DNA) mà không cần cài Blender.
 * Chỉ dùng cho file 2.6x–2.7x (lưới lưu bằng MVert / MLoop / MPoly).
 */
export class Blend {
  constructor(file) {
    let b = fs.readFileSync(file)
    if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b)
    if (b.toString('latin1', 0, 7) !== 'BLENDER') throw new Error(`${file}: không phải .blend thường`)
    this.b = b
    this.ps = b[7] === 0x2d ? 8 : 4
    this.version = b.toString('latin1', 9, 12)
    this.blocks = []
    this.at = new Map()
    let o = 12
    for (;;) {
      const code = b.toString('latin1', o, o + 4).replace(/\0/g, '')
      const len = b.readInt32LE(o + 4), old = this.ptr(o + 8), sdna = b.readInt32LE(o + 8 + this.ps), count = b.readInt32LE(o + 12 + this.ps)
      const d = o + 16 + this.ps
      if (code === 'ENDB') break
      const k = { code, len, old, sdna, count, d }
      this.blocks.push(k)
      this.at.set(old, k)
      if (code === 'DNA1') this.dna(d)
      o = d + len
    }
  }
  ptr(o) { return this.ps === 8 ? this.b.readBigUInt64LE(o) : BigInt(this.b.readUInt32LE(o)) }
  dna(o) {
    const { b } = this
    const list = (skip) => { o += skip; const n = b.readInt32LE(o); o += 4; const r = []; for (let i = 0; i < n; i++) { const e = b.indexOf(0, o); r.push(b.toString('latin1', o, e)); o = e + 1 } o = (o + 3) & ~3; return r }
    const base = o
    const pad = () => { while ((o - base) & 3) o++ }
    const names = (() => { o += 8; const n = b.readInt32LE(o); o += 4; const r = []; for (let i = 0; i < n; i++) { const e = b.indexOf(0, o); r.push(b.toString('latin1', o, e)); o = e + 1 } pad(); return r })()
    const types = (() => { o += 4; const n = b.readInt32LE(o); o += 4; const r = []; for (let i = 0; i < n; i++) { const e = b.indexOf(0, o); r.push(b.toString('latin1', o, e)); o = e + 1 } pad(); return r })()
    void list
    o += 4
    const size = types.map(() => { const x = b.readUInt16LE(o); o += 2; return x }); pad()
    o += 4
    const n = b.readInt32LE(o); o += 4
    this.structs = []
    this.byName = {}
    for (let i = 0; i < n; i++) {
      const type = types[b.readUInt16LE(o)], fields = {}
      const fc = b.readUInt16LE(o + 2); o += 4
      let at = 0
      for (let k = 0; k < fc; k++) {
        const t = types[b.readUInt16LE(o)], raw = names[b.readUInt16LE(o + 2)], ts = size[types.indexOf(t)]; o += 4
        const dims = [...raw.matchAll(/\[(\d+)\]/g)].reduce((s, m) => s * +m[1], 1)
        const isPtr = raw.startsWith('*') || raw.startsWith('(')
        const name = raw.replace(/^[(*]+/, '').replace(/[)[].*$/, '')
        fields[name] = { t, at, n: dims, ptr: isPtr }
        at += (isPtr ? this.ps : ts) * dims
      }
      const s = { type, fields, size: at }
      this.structs.push(s)
      this.byName[type] = s
    }
  }
  /** Đọc một trường; struct lồng nhau thì trả về bản ghi con */
  get(r, f) {
    const s = this.byName[r.type].fields[f]
    if (!s) return undefined
    const o = r.o + s.at, { b } = this
    const one = (i) => {
      if (s.ptr) return this.ptr(o + i * this.ps)
      if (s.t === 'float') return b.readFloatLE(o + i * 4)
      if (s.t === 'int') return b.readInt32LE(o + i * 4)
      if (s.t === 'short') return b.readInt16LE(o + i * 2)
      if (s.t === 'char') return b.readInt8(o + i)
      return { type: s.t, o: o + i * this.byName[s.t].size }
    }
    if (s.t === 'char' && s.n > 1 && !s.ptr) { const e = b.indexOf(0, o); return b.toString('latin1', o, Math.min(e, o + s.n)) }
    return s.n === 1 ? one(0) : Array.from({ length: s.n }, (_, i) => one(i))
  }
  /** Các bản ghi mà con trỏ trỏ tới */
  deref(p, type) {
    const k = this.at.get(p)
    if (!k) return []
    const t = type ?? this.structs[k.sdna].type
    const z = this.byName[t].size
    return Array.from({ length: Math.floor(k.len / z) }, (_, i) => ({ type: t, o: k.d + i * z }))
  }
  list(r, f) { const l = this.get(r, f), out = []; let p = this.get(l, 'first'); while (p) { const [x] = this.deref(p); if (!x) break; out.push(x); p = this.get(x, 'next') ?? 0n; if (typeof p !== 'bigint') p = 0n } return out }
  all(code) { return this.blocks.filter((k) => k.code === code).map((k) => ({ type: this.structs[k.sdna].type, o: k.d })) }
  name(r) { return this.get(this.get(r, 'id'), 'name').slice(2) }
}
