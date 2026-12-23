import { useMemo, useEffect, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useAppStore } from '../store/appStore'

function createGradientTexture(
  from: string,
  to: string,
  angle: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  // CSS angles, like the viewport's preview gradient: 0° points up, 90° right, 180° down
  const rad = (angle * Math.PI) / 180
  const dx = Math.sin(rad)
  const dy = -Math.cos(rad)
  const cx = canvas.width / 2
  const cy = canvas.height / 2
  // Long enough to reach the corners, as a CSS gradient line is
  const half = ((Math.abs(dx) + Math.abs(dy)) * canvas.width) / 2
  const x0 = cx - dx * half
  const y0 = cy - dy * half
  const x1 = cx + dx * half
  const y1 = cy + dy * half
  const grad = ctx.createLinearGradient(x0, y0, x1, y1)
  grad.addColorStop(0, from)
  grad.addColorStop(1, to)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

const DEFAULT_GRADIENT = { from: '#0f0c29', to: '#302b63', angle: 135 }

export function BackgroundPlane() {
  const backgroundType = useAppStore((s) => s.backgroundType)
  const backgroundColor = useAppStore((s) => s.backgroundColor)
  const backgroundGradient = useAppStore((s) => s.backgroundGradient)
  const backgroundImageUrl = useAppStore((s) => s.backgroundImageUrl)
  const showSurface = useAppStore((s) => s.showSurface)
  const { invalidate } = useThree()

  const gradData = backgroundGradient ?? DEFAULT_GRADIENT
  const gradientTexture = useMemo(
    () => createGradientTexture(gradData.from, gradData.to, gradData.angle),
    [gradData.from, gradData.to, gradData.angle]
  )

  // Async image texture loading — useState ensures re-render when loaded
  const [imageTexture, setImageTexture] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    if (!backgroundImageUrl) {
      const timeout = window.setTimeout(() => {
        setImageTexture((prev) => { prev?.dispose(); return null })
        invalidate()
      }, 0)
      return () => window.clearTimeout(timeout)
    }
    const loader = new THREE.TextureLoader()
    loader.load(backgroundImageUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
      setImageTexture((prev) => { prev?.dispose(); return tex })
      invalidate()
    })
  }, [backgroundImageUrl, invalidate])

  useEffect(() => {
    invalidate()
  }, [backgroundType, backgroundColor, gradientTexture, imageTexture, invalidate, showSurface])

  if (backgroundType === 'transparent' || showSurface) return null
  if (backgroundType === 'image') {
    if (!imageTexture) return null
    return <primitive attach="background" object={imageTexture} />
  }
  if (backgroundType === 'gradient') return <primitive attach="background" object={gradientTexture} />

  return <color attach="background" args={[backgroundColor]} />
}
