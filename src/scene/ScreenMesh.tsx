import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../store/appStore'
import { DEVICES } from '../utils/constants'
import { createRoundedRectShape } from '../utils/geometry'

function createPlaceholderTexture(
  w: number,
  h: number,
  deviceName: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(w, 512)
  canvas.height = Math.min(h, 1024)
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height)
  grad.addColorStop(0, '#1a1a2e')
  grad.addColorStop(1, '#0f0f1a')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#333344'
  ctx.font = `${Math.round(canvas.width * 0.04)}px system-ui`
  ctx.textAlign = 'center'
  ctx.fillText('Drop screenshot', canvas.width / 2, canvas.height / 2 - 10)
  ctx.fillText(`for ${deviceName}`, canvas.width / 2, canvas.height / 2 + 14)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function ScreenMesh({ frontZ }: { frontZ: number }) {
  const imageUrl = useAppStore((s) => s.imageUrl)
  const device = DEVICES[useAppStore((s) => s.deviceId)]

  const screenWidth = device.width - device.screenInset * 2
  const screenHeight = device.height - device.screenInset * 2
  const screenCornerRadius = device.cornerRadius - device.screenInset

  const screenGeometry = useMemo(() => {
    const shape = createRoundedRectShape(
      screenWidth,
      screenHeight,
      screenCornerRadius
    )
    const geom = new THREE.ShapeGeometry(shape)
    const pos = geom.attributes.position
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (pos.getX(i) + screenWidth / 2) / screenWidth
      uv[i * 2 + 1] = (pos.getY(i) + screenHeight / 2) / screenHeight
    }
    geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    return geom
  }, [screenWidth, screenHeight, screenCornerRadius])

  const placeholderTexture = useMemo(
    () =>
      createPlaceholderTexture(
        device.screenResolution.width,
        device.screenResolution.height,
        device.name
      ),
    [device.screenResolution.width, device.screenResolution.height, device.name]
  )

  const prevTexRef = useRef<THREE.Texture | null>(null)
  const texture = useMemo(() => {
    if (prevTexRef.current) {
      prevTexRef.current.dispose()
      prevTexRef.current = null
    }
    if (!imageUrl) return null
    const tex = new THREE.TextureLoader().load(imageUrl)
    tex.colorSpace = THREE.SRGBColorSpace
    prevTexRef.current = tex
    return tex
  }, [imageUrl])

  return (
    <mesh geometry={screenGeometry} position={[0, 0, frontZ]}>
      <meshBasicMaterial
        map={texture ?? placeholderTexture}
        toneMapped={false}
      />
    </mesh>
  )
}
