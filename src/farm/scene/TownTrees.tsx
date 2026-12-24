import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Tree } from '@dgreenheck/ez-tree'
import { STREET_TREES, TOWN } from '../world/town'

const windTime = { value: 0 }

function makeLeafMat(src: THREE.MeshPhongMaterial) {
  const mat = new THREE.MeshStandardMaterial({
    map: src.map,
    color: src.color,
    alphaTest: src.alphaTest || 0.5,
    side: THREE.DoubleSide,
    roughness: 0.8,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        float ph = mvPosition.x * 0.21 + mvPosition.z * 0.17 + mvPosition.y * 0.4;
        float k = clamp(mvPosition.y * 0.04, 0.0, 1.0);
        vec3 sway = vec3(
          sin(uTime * 1.1 + ph) * 0.6 + sin(uTime * 2.7 + ph * 1.9) * 0.25,
          sin(uTime * 3.3 + ph * 2.3) * 0.15,
          cos(uTime * 0.9 + ph) * 0.4
        ) * (0.06 + 0.12 * k);
        mvPosition.xyz += sway;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`,
      )
  }
  return mat
}

export function TownTrees() {
  const data = useMemo(() => {
    const t = new Tree()
    t.loadPreset('Ash Medium')
    t.options.seed = 88
    t.generate()
    const box = new THREE.Box3().setFromObject(t)
    const treeH = box.max.y - box.min.y
    return {
      branchGeo: t.branchesMesh.geometry,
      leafGeo: t.leavesMesh.geometry,
      branchMat: t.branchesMesh.material as THREE.Material,
      leafMat: makeLeafMat(t.leavesMesh.material as THREE.MeshPhongMaterial),
      treeH,
    }
  }, [])

  const branchRef = useRef<THREE.InstancedMesh>(null)
  const leafRef = useRef<THREE.InstancedMesh>(null)
  const n = STREET_TREES.length

  useLayoutEffect(() => {
    const s = 4.2 / data.treeH
    STREET_TREES.forEach((p, i) => {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(p.x, TOWN.ground, p.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 1.4, 0)),
        new THREE.Vector3(s, s, s),
      )
      branchRef.current!.setMatrixAt(i, m)
      leafRef.current!.setMatrixAt(i, m)
    })
    branchRef.current!.instanceMatrix.needsUpdate = true
    leafRef.current!.instanceMatrix.needsUpdate = true
    branchRef.current!.computeBoundingSphere()
    leafRef.current!.computeBoundingSphere()
  }, [data])

  useFrame((_, dt) => { windTime.value += dt })

  return (
    <group>
      <instancedMesh ref={branchRef} args={[data.branchGeo, data.branchMat, n]} castShadow receiveShadow />
      <instancedMesh ref={leafRef} args={[data.leafGeo, data.leafMat, n]} castShadow receiveShadow />
    </group>
  )
}
