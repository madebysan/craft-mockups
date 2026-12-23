import { useEffect } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useAppStore } from '../store/appStore'

export function SurfaceShadow() {
  const showSurface = useAppStore((s) => s.showSurface)
  const showShadow = useAppStore((s) => s.showShadow)
  const shadowOpacity = useAppStore((s) => s.shadowOpacity)
  const shadowMode = useAppStore((s) => s.shadowMode)
  const backgroundType = useAppStore((s) => s.backgroundType)
  const backgroundColor = useAppStore((s) => s.backgroundColor)
  const { scene } = useThree()

  const surfaceColor =
    backgroundType === 'solid' ? backgroundColor : '#e8e8e8'

  // Surface mode: set scene.background to surface color
  useEffect(() => {
    if (showSurface && backgroundType !== 'transparent') {
      scene.background = new THREE.Color(surfaceColor)
    }
  }, [showSurface, surfaceColor, backgroundType, scene])

  if (!showShadow) return null

  // Flat: floor directly under phone (y=-3.8 matches phone bottom)
  // Standing: wall behind phone
  if (shadowMode === 'flat') {
    return (
      <mesh
        position={[0, -3.8, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[40, 40]} />
        <shadowMaterial opacity={shadowOpacity} />
      </mesh>
    )
  }

  return (
    <mesh
      position={[0, 0, 4]}
      rotation={[0, Math.PI, 0]}
      receiveShadow
    >
      <planeGeometry args={[40, 40]} />
      <shadowMaterial opacity={shadowOpacity} />
    </mesh>
  )
}
