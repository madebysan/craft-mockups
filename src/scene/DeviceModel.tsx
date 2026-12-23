import { useMemo } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../store/appStore'
import { DEVICES } from '../utils/constants'
import { createRoundedRectShape } from '../utils/geometry'
import { ScreenMesh } from './ScreenMesh'

const BEVEL = 0.03

export function DeviceModel() {
  const device = DEVICES[useAppStore((s) => s.deviceId)]
  const deviceColor = useAppStore((s) => s.deviceColor)
  const colorHex = device.colors[deviceColor] ?? '#888888'

  const { width, height, depth, cornerRadius, screenInset } = device
  const FRONT_Z = depth / 2 + BEVEL
  const BACK_Z = -(depth / 2 + BEVEL)

  const bodyGeometry = useMemo(() => {
    const shape = createRoundedRectShape(width, height, cornerRadius)
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: depth,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelSegments: 12,
      curveSegments: 32,
    })
    geom.translate(0, 0, -depth / 2)
    return geom
  }, [width, height, depth, cornerRadius])

  const bezelShape = useMemo(
    () =>
      createRoundedRectShape(
        width - screenInset * 0.5,
        height - screenInset * 0.5,
        cornerRadius - screenInset * 0.25
      ),
    [width, height, cornerRadius, screenInset]
  )

  const dynamicIslandGeometry = useMemo(() => {
    // iPhone-style Dynamic Island
    const pillShape = createRoundedRectShape(0.6, 0.18, 0.09)
    return new THREE.ShapeGeometry(pillShape)
  }, [])

  const isIphone = device.id.startsWith('iphone')
  const isGalaxy = device.id.startsWith('galaxy')

  // Camera module dimensions vary by device
  const cameraIslandGeometry = useMemo(() => {
    if (isGalaxy) {
      // Galaxy: horizontal camera bar (wider, shorter)
      return new THREE.ShapeGeometry(
        createRoundedRectShape(1.2, 0.4, 0.15)
      )
    }
    // iPhone: square camera island
    return new THREE.ShapeGeometry(
      createRoundedRectShape(0.9, 0.9, 0.2)
    )
  }, [isGalaxy])

  return (
    <group>
      {/* Phone body */}
      <mesh geometry={bodyGeometry}>
        <meshStandardMaterial
          color={colorHex}
          roughness={0.3}
          metalness={0.8}
        />
      </mesh>

      {/* Screen bezel */}
      <mesh position={[0, 0, FRONT_Z + 0.001]}>
        <shapeGeometry args={[bezelShape]} />
        <meshBasicMaterial color="#000000" />
      </mesh>

      {/* Screen content */}
      <ScreenMesh frontZ={FRONT_Z + 0.002} />

      {/* Dynamic Island (iPhone) or punch-hole (Galaxy) */}
      {isIphone && (
        <mesh
          geometry={dynamicIslandGeometry}
          position={[0, height / 2 - 0.55, FRONT_Z + 0.003]}
        >
          <meshBasicMaterial color="#000000" />
        </mesh>
      )}
      {isGalaxy && (
        <mesh position={[0, height / 2 - 0.4, FRONT_Z + 0.003]}>
          <circleGeometry args={[0.08, 32]} />
          <meshBasicMaterial color="#000000" />
        </mesh>
      )}

      {/* Camera module (back) */}
      <mesh
        geometry={cameraIslandGeometry}
        position={[
          isGalaxy ? 0 : -width / 2 + 0.65,
          height / 2 - 0.65,
          BACK_Z - 0.001,
        ]}
        rotation={[0, Math.PI, 0]}
      >
        <meshStandardMaterial color="#111111" roughness={0.5} metalness={0.6} />
      </mesh>

      {/* Camera lenses (back) */}
      {(isIphone
        ? [
            [-width / 2 + 0.45, height / 2 - 0.45],
            [-width / 2 + 0.85, height / 2 - 0.45],
            [-width / 2 + 0.45, height / 2 - 0.85],
          ]
        : [
            // Galaxy: horizontal row of lenses
            [-0.35, height / 2 - 0.65],
            [0, height / 2 - 0.65],
            [0.35, height / 2 - 0.65],
          ]
      ).map(([x, y], i) => (
        <mesh
          key={i}
          position={[x, y, BACK_Z - 0.01]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[0.12, 0.12, 0.02, 32]} />
          <meshStandardMaterial
            color="#0a0a0a"
            roughness={0.1}
            metalness={0.9}
          />
        </mesh>
      ))}
    </group>
  )
}
