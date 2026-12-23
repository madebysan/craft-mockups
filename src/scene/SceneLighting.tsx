import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Environment } from '@react-three/drei'
import { useAppStore } from '../store/appStore'

// Local HDRI files — no CDN dependency, works offline
const ENV_HDRI_FILES: Record<string, string> = {
  studio: '/hdri/studio_small_09_2k.hdr',
  apartment: '/hdri/lebombo_2k.hdr',
  city: '/hdri/potsdamer_platz_2k.hdr',
  forest: '/hdri/forest_slope_2k.hdr',
  lobby: '/hdri/st_fagans_interior_2k.hdr',
  night: '/hdri/dikhololo_night_2k.hdr',
  park: '/hdri/rooitou_park_2k.hdr',
  sunset: '/hdri/venice_sunset_2k.hdr',
  warehouse: '/hdri/empty_warehouse_01_2k.hdr',
}

export function SceneLighting() {
  const envPreset = useAppStore((s) => s.envPreset)
  const envIntensity = useAppStore((s) => s.envIntensity)
  const keyLightIntensity = useAppStore((s) => s.keyLightIntensity)
  const keyLightAngle = useAppStore((s) => s.keyLightAngle)
  const keyLightHeight = useAppStore((s) => s.keyLightHeight)
  const envRotation = useAppStore((s) => s.envRotation)
  const showShadow = useAppStore((s) => s.showShadow)
  const shadowBlur = useAppStore((s) => s.shadowBlur)
  const lightRef = useRef<THREE.DirectionalLight>(null)

  const keyLightPos = useMemo(() => {
    const rad = (keyLightAngle * Math.PI) / 180
    const dist = 8
    return [
      Math.sin(rad) * dist,
      keyLightHeight,
      Math.cos(rad) * dist,
    ] as [number, number, number]
  }, [keyLightAngle, keyLightHeight])

  const envRot = useMemo(
    () => [0, (envRotation * Math.PI) / 180, 0] as [number, number, number],
    [envRotation]
  )

  return (
    <>
      <ambientLight intensity={0.24} />
      <directionalLight
        ref={lightRef}
        position={keyLightPos}
        intensity={keyLightIntensity}
        castShadow={showShadow}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.5}
        shadow-camera-far={30}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-radius={shadowBlur}
        shadow-bias={-0.002}
      />
      <directionalLight position={[-3, 2, -4]} intensity={0.28} />
      <Environment
        files={ENV_HDRI_FILES[envPreset] ?? ENV_HDRI_FILES.studio}
        background={false}
        environmentIntensity={envIntensity}
        environmentRotation={envRot}
      />
    </>
  )
}
