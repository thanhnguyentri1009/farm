/*
 * Âm thanh tạo bằng Web Audio (không tải file): tiếng xu, búa, lỗi, trúng đòn… Âm lượng chỉnh trong cài đặt.
 */

export type Sfx = 'click' | 'horn' | 'coin' | 'error' | 'hammer' | 'success' | 'fail' | 'open' | 'hit' | 'crit' | 'hurt' | 'swing' | 'shoot' | 'magic' | 'pickup' | 'level' | 'mine' | 'door' | 'step' | 'boom' | 'pew' | 'zap' | 'ice'

let ctx: AudioContext | null = null
export const audioSettings = { volume: 0.5 }

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!ctx) return
  const t = ctx.currentTime + delay
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur)
  g.gain.setValueAtTime(vol * audioSettings.volume, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ctx.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function noise(dur: number, vol: number, delay = 0) {
  if (!ctx) return
  const len = Math.floor(ctx.sampleRate * dur)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = ctx.createBufferSource()
  const g = ctx.createGain()
  src.buffer = buf
  g.gain.value = vol * audioSettings.volume
  src.connect(g).connect(ctx.destination)
  src.start(ctx.currentTime + delay)
}

/** Phát một hiệu ứng âm thanh (tạo AudioContext ở lần đầu, sau thao tác của người chơi) */
export function sfx(kind: Sfx) {
  if (audioSettings.volume <= 0) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    return
  }
  switch (kind) {
    case 'coin': tone(1320, 0.08, 'square', 0.08); tone(1760, 0.12, 'square', 0.07, 0, 0.06); break
    case 'error': tone(180, 0.18, 'sawtooth', 0.08); break
    case 'hammer': noise(0.08, 0.25); tone(880, 0.25, 'triangle', 0.12, -200); break
    case 'success': [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'triangle', 0.12, 0, i * 0.08)); break
    case 'fail': tone(330, 0.25, 'triangle', 0.12, -150); break
    case 'open': tone(660, 0.06, 'sine', 0.08); break
    case 'hit': noise(0.06, 0.2); tone(220, 0.08, 'square', 0.06, -80); break
    case 'crit': noise(0.1, 0.3); tone(440, 0.15, 'square', 0.08, -200); break
    case 'hurt': tone(160, 0.2, 'sawtooth', 0.12, -60); break
    case 'swing': noise(0.07, 0.08); break
    case 'shoot': tone(900, 0.1, 'triangle', 0.06, -500); break
    case 'magic': tone(600, 0.25, 'sine', 0.08, 500); break
    case 'pickup': tone(990, 0.06, 'sine', 0.08); tone(1480, 0.08, 'sine', 0.07, 0, 0.05); break
    case 'level': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.12, 0, i * 0.1)); break
    case 'mine': noise(0.05, 0.2); tone(1200, 0.06, 'square', 0.04); break
    case 'door': tone(140, 0.2, 'triangle', 0.1, 40); break
    case 'click': tone(2600, 0.04, 'square', 0.09, -900); break
    case 'horn': tone(196, 0.9, 'sawtooth', 0.1, 12); tone(98, 0.9, 'triangle', 0.14, 6); break
    case 'step': noise(0.03, 0.03); break
    case 'boom': noise(0.45, 0.28); tone(130, 0.5, 'sine', 0.35, -95); tone(70, 0.6, 'triangle', 0.25, -35); break
    case 'pew': tone(1700, 0.22, 'square', 0.05, -1450); tone(2300, 0.16, 'triangle', 0.07, -1800); break
    case 'zap': noise(0.14, 0.2); tone(2200, 0.14, 'sawtooth', 0.06, -2000); tone(1500, 0.18, 'sawtooth', 0.05, -1300, 0.09); break
    case 'ice': [2100, 2650, 3150, 3900].forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, -150, i * 0.05)); noise(0.2, 0.07); break
  }
}
