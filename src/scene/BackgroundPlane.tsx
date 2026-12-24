import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useAppStore } from '../store/appStore'

/** Loads the background image for exports (src/render/finish.ts), which paint every background themselves. */
export function BackgroundPlane() {
  const backgroundType = useAppStore((s) => s.backgroundType)
  const backgroundImageUrl = useAppStore((s) => s.backgroundImageUrl)
  const showSurface = useAppStore((s) => s.showSurface)
  const { invalidate } = useThree()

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
  }, [backgroundType, imageTexture, invalidate, showSurface])

  if (backgroundType !== 'image' || showSurface || !imageTexture) return null
  return <primitive attach="background" object={imageTexture} />
}
