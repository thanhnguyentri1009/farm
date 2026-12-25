import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { FOG_COLOR, IS_MOBILE } from '../../shared/engine/config'
import { nightGlow } from '../../shared/engine/nightGlow'
import { mulberry32 } from '../../shared/engine/random'
import { useRpg } from '../systems/rpgStore'
import { timeOfDay } from '../systems/state'
import { TICK_MS, clockTick, dayLight, lightDirection, type DayLight } from '../systems/dayNight'
import { skyLight } from './skyLight'

/** Dev: `?hour=21` giữ trời ở 21h để xem ban đêm (không đổi đồng hồ trong save) */
const HOUR_PARAM = import.meta.env.DEV ? new URLSearchParams(location.search).get('hour') : null
const FIXED_HOUR = HOUR_PARAM !== null && HOUR_PARAM !== '' ? Number(HOUR_PARAM) : NaN

const C = {
  noon: new THREE.Color('#fff2e0'),
  warm: new THREE.Color('#ff9556'),
  moon: new THREE.Color('#9db4ff'),
  fogDay: new THREE.Color(FOG_COLOR),
  fogWarm: new THREE.Color('#b8968a'),
  fogNight: new THREE.Color('#1b2233'),
  hemiSkyDay: new THREE.Color('#fff1d6'),
  hemiSkyNight: new THREE.Color('#5d73b8'),
  hemiGroundDay: new THREE.Color('#5a5040'),
  hemiGroundNight: new THREE.Color('#1a1e2a'),
}

const STAR_COUNT = IS_MOBILE ? 450 : 900
const STAR_RADIUS = 520 // trong far 800 của camera

/** Sao trên nửa vòm trời: một Points, chỉ hiện khi tối */
function starGeometry() {
  const r = mulberry32(2026)
  const pos = new Float32Array(STAR_COUNT * 3)
  const col = new Float32Array(STAR_COUNT * 3)
  for (let i = 0; i < STAR_COUNT; i++) {
    // phân bố đều trên mặt cầu, bỏ phần sát chân trời (bị sương và rừng che)
    const y = 0.08 + r() * 0.92
    const a = r() * Math.PI * 2
    const s = Math.sqrt(1 - y * y)
    pos.set([Math.cos(a) * s * STAR_RADIUS, y * STAR_RADIUS, Math.sin(a) * s * STAR_RADIUS], i * 3)
    const b = 0.45 + r() * 0.55
    const tint = r() // vài sao hơi xanh, vài sao hơi vàng
    col.set([b * (tint < 0.2 ? 0.8 : 1), b * 0.95, b * (tint > 0.85 ? 0.75 : 1)], i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

const STAR_MAT = new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false })

/**
 * Chu kỳ ngày đêm ngoài trời: 30 phút thật = 1 ngày game (đồng hồ ở `game.clock`).
 * Mỗi khung hình chỉ đổi số trên đèn / vật liệu có sẵn: không thêm draw call ngoài lớp sao
 */
export function DayNight() {
  const hemi = useRef<THREE.HemisphereLight>(null)
  const stars = useRef<THREE.Points>(null)
  const starGeo = useMemo(() => starGeometry(), [])
  const st = useMemo(() => ({ l: { light: 0, bg: 0, env: 0, hemi: 0, night: 0, warm: 0 } as DayLight }), [])

  useFrame(({ scene, camera }) => {
    let hour = FIXED_HOUR
    if (Number.isNaN(hour)) {
      // đồng hồ nhảy từng phút: cộng phần lẻ theo thời gian thật để mặt trời trôi mượt
      const frac = clockTick.at ? Math.min(1, (performance.now() - clockTick.at) / TICK_MS) : 0
      hour = (timeOfDay(useRpg.getState().game.clock) + frac) / 60
    }
    const l = dayLight(hour, st.l)
    const isSun = lightDirection(hour, skyLight.dir)

    skyLight.intensity = l.light
    if (isSun) skyLight.color.copy(C.noon).lerp(C.warm, l.warm)
    else skyLight.color.copy(C.moon)

    scene.backgroundIntensity = l.bg
    scene.environmentIntensity = l.env
    if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(C.fogDay).lerp(C.fogWarm, l.warm * 0.6).lerp(C.fogNight, l.night)

    const h = hemi.current
    if (h) {
      h.intensity = l.hemi
      h.color.copy(C.hemiSkyDay).lerp(C.hemiSkyNight, l.night)
      h.groundColor.copy(C.hemiGroundDay).lerp(C.hemiGroundNight, l.night)
    }

    for (const [m, [day, night]] of nightGlow) m.emissiveIntensity = day + (night - day) * l.night

    const s = stars.current
    if (s) {
      s.visible = l.night > 0.05
      STAR_MAT.opacity = l.night * 0.9
      s.position.copy(camera.position)
    }
  })

  return (
    <>
      <hemisphereLight ref={hemi} args={['#fff1d6', '#5a5040', 0.35]} />
      <points ref={stars} geometry={starGeo} material={STAR_MAT} frustumCulled={false} renderOrder={-1} />
    </>
  )
}
