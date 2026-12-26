import { Suspense, useCallback, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import * as THREE from 'three'
import { IS_MOBILE } from '../shared/engine/config'
import { TouchControls } from '../shared/engine/TouchControls'
import { preloadCharacter } from '../shared/character/characterLoader'
import type { LookId } from '../shared/character/rig/looks'
import { CLASSES } from './data/classes'
import { NPCS } from './data/town'
import { useRpg } from './systems/rpgStore'
import { useWorld } from './world/travel'
import { RpgScene } from './RpgScene'
import { RpgHud } from './ui/RpgHud'
import { LobbyScene } from './ui/start/LobbyScene'
import { ClassSelect, LoadingBar, NameEntry, SlotPicker, TitleScreen } from './ui/start/StartScreens'
import { reducedMotion, useFlow } from './ui/start/flow'
import './ui/rpg.css'

function Loader() {
  const { active, progress } = useProgress()
  // đang chuyển cảnh thì màn chờ của RPG lo phần hiển thị
  const fading = useWorld((s) => s.fading)
  if (!active || fading) return null
  return (
    <div className="loader">
      <p>Travelling to Deerbrook… {Math.round(progress)}%</p>
      <div className="bar">
        <div style={{ width: `${progress}%` }} />
      </div>
    </div>
  )
}

/** Tải trước model / animation, có tiến độ và "Thử lại" khi lỗi */
function usePreload(models: LookId[], run: boolean) {
  const [p, setP] = useState({ done: 0, total: 1, ready: false, error: '' })
  const [attempt, setAttempt] = useState(0)
  const key = models.join(',')
  useEffect(() => {
    if (!run) return
    let alive = true
    preloadCharacter(key.split(',') as LookId[], (done, total) => alive && setP((x) => ({ ...x, done, total })))
      .then(() => alive && setP((x) => ({ ...x, ready: true, error: '' })))
      .catch(() => alive && setP((x) => ({ ...x, error: 'Could not load the characters. Check your connection.' })))
    return () => {
      alive = false
    }
  }, [key, run, attempt])
  const retry = useCallback(() => {
    setP({ done: 0, total: 1, ready: false, error: '' })
    setAttempt((n) => n + 1)
  }, [])
  return { ...p, retry }
}

const LOBBY_MODELS: LookId[] = ['warrior', 'ranger', 'mage']

/** Màn hình chính + chọn class trên cảnh sảnh guild (cảnh nhẹ riêng) */
function Lobby() {
  const screen = useFlow((f) => f.screen)
  const go = useFlow((f) => f.go)
  const load = usePreload(LOBBY_MODELS, true)
  const [fading, setFading] = useState(false)
  const onStart = () => {
    // nhân vật ăn mừng, màn hình tối dần rồi vào game
    setFading(true)
    setTimeout(() => go('loading'), reducedMotion() ? 150 : 1400)
  }
  if (!load.ready) return <LoadingBar label="Opening the guild hall…" done={load.done} total={load.total} error={load.error} retry={load.retry} />
  return (
    <>
      <Canvas shadows dpr={IS_MOBILE ? [1, 1.25] : [1, 1.5]} camera={{ fov: 40, near: 0.1, far: 40 }} gl={{ toneMapping: THREE.ACESFilmicToneMapping }}>
        <Suspense fallback={null}>
          <LobbyScene />
        </Suspense>
      </Canvas>
      <div className="start-ui">
        {screen === 'title' && <TitleScreen />}
        {screen === 'slots' && <SlotPicker />}
        {screen === 'select' && <ClassSelect />}
        {screen === 'name' && <NameEntry onStart={onStart} />}
      </div>
      <div className={`start-fade${fading ? ' on' : ''}`} />
    </>
  )
}

/** Tải model của class + NPC thị trấn rồi vào game */
function Loading() {
  const go = useFlow((f) => f.go)
  const classId = useRpg((s) => s.game.classId)
  const models = [...new Set<LookId>([CLASSES[classId].modelId, ...NPCS.map((n) => n.model), 'villager', 'villager2', 'merchant', 'traveler', 'smith', 'scholar'])]
  const load = usePreload(models, true)
  useEffect(() => {
    if (load.ready) go('game')
  }, [load.ready, go])
  return <LoadingBar label="Travelling to Deerbrook…" done={load.done} total={load.total} error={load.error} retry={load.retry} />
}

function Game() {
  return (
    <>
      <Canvas
        shadows
        dpr={IS_MOBILE ? [1, 1.25] : [1, 1.5]}
        camera={{ fov: 65, near: 0.1, far: 800 }}
        gl={{ toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.95 }}
      >
        <Suspense fallback={null}>
          <RpgScene />
        </Suspense>
      </Canvas>
      {IS_MOBILE && <TouchControls action="⚔" />}
      <RpgHud />
      <Loader />
    </>
  )
}

/** Ứng dụng chế độ RPG (nông trại tạm tắt; mở lại bằng ?farm) */
export default function RpgApp() {
  const screen = useFlow((f) => f.screen)
  if (screen === 'game') return <Game />
  if (screen === 'loading') return <Loading />
  return <Lobby />
}
