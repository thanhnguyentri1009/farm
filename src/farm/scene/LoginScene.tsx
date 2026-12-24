import { useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import { FOG_COLOR, SKY_HDRI, SUN_COLOR, SUN_INTENSITY, SUN_POSITION } from '../../shared/engine/config'
import { Barn, BARN_COLLIDERS } from './Barn'
import { Fence } from './Fence'
import { Grass } from './Grass'
import { House, HOUSE_COLLIDERS } from './House'
import { Market, MARKET_COLLIDERS } from './Market'
import { Placed } from './Placed'
import { River } from './River'
import { RiverPath } from './RiverPath'
import { Shop, SHOP_COLLIDERS } from './Shop'
import { Terrain } from './Terrain'
import { Town } from './Town'
import { Water } from './Water'
import { HorizonTrees } from './HorizonTrees'

/** Camera cố định nhìn vào trang trại từ góc cao đông-nam */
function CameraSetup() {
  const { camera } = useThree()
  useEffect(() => { camera.lookAt(-5, 2, -5) }, [camera])
  return null
}

/** Toàn bộ cảnh game thật, không có Player, dùng làm nền màn hình đăng nhập */
export function LoginScene() {
  return (
    <Canvas
      style={{ position: 'absolute', inset: 0 }}
      camera={{ position: [20, 14, 28], fov: 55 }}
      gl={{ antialias: true }}
      shadows={false}
    >
      <CameraSetup />
      <Environment files={SKY_HDRI} background backgroundIntensity={0.55} environmentIntensity={0.6} />
      <fog attach="fog" args={[FOG_COLOR, 80, 400]} />
      <directionalLight position={SUN_POSITION} color={SUN_COLOR} intensity={SUN_INTENSITY} castShadow={false} />
      <ambientLight intensity={0.3} />

      <Terrain />
      <Grass />
      <Fence />

      <Placed id="shop"   colliders={SHOP_COLLIDERS}>    <Shop />      </Placed>
      <Placed id="barn"   colliders={BARN_COLLIDERS}>    <Barn />      </Placed>
      <Placed id="house"  colliders={HOUSE_COLLIDERS}>   <House />     </Placed>
      <Placed id="market" colliders={MARKET_COLLIDERS}>  <Market />    </Placed>

      <River />
      <RiverPath />
      <Town />
      <HorizonTrees />
      <Water />
    </Canvas>
  )
}
