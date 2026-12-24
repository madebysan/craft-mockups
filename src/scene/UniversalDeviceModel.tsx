import { useMemo, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { useAppStore } from '../store/appStore'
import { patchScreenTone, setScreenEmitOnly } from './screenTone'
import { DEFAULT_DEVICE_ID, DEVICES, type DeviceMaterials } from '../utils/constants'
import { drawSmudges } from '../utils/smudge'
import { drawWallpaper } from '../utils/wallpaper'

const TARGET_HEIGHT = 7.5

// Store video element globally so export can access it
export let activeVideoElement: HTMLVideoElement | null = null

function applyFlip(tex: THREE.Texture, { flipH, flipV }: { flipH: boolean; flipV: boolean }) {
  tex.repeat.set(flipH ? -1 : 1, flipV ? -1 : 1)
  tex.offset.set(flipH ? 1 : 0, flipV ? 1 : 0)
}

/** Resolves once the video has moved, or after a while if it can't. */
function seek(video: HTMLVideoElement, seconds: number) {
  return new Promise<void>((resolve) => {
    video.addEventListener('seeked', () => resolve(), { once: true })
    window.setTimeout(resolve, 3000)
    video.currentTime = seconds
  })
}

// =====================================================
// Hooks (material names come from manifest, not constants)
// =====================================================

function useScreenMaterial() {
  const imageUrl = useAppStore((s) => s.imageUrl)
  const videoUrl = useAppStore((s) => s.videoUrl)
  const flipH = useAppStore((s) => s.flipH)
  const flipV = useAppStore((s) => s.flipV)
  const screenGlow = useAppStore((s) => s.screenGlow)
  const invalidate = useThree((s) => s.invalidate)
  // Full anisotropic filtering keeps an angled screen's text sharp instead of smeared
  const anisotropy = useThree((s) => s.gl.capabilities.getMaxAnisotropy())
  const [videoMaterial, setVideoMaterial] = useState<THREE.MeshStandardMaterial | null>(null)
  const videoTexRef = useRef<THREE.VideoTexture | null>(null)

  useEffect(() => {
    if (!videoUrl) {
      if (activeVideoElement) {
        activeVideoElement.pause()
        activeVideoElement.src = ''
        activeVideoElement = null
      }
      videoTexRef.current = null
      setVideoMaterial(null)
      return
    }
    const video = document.createElement('video')
    video.src = videoUrl
    video.crossOrigin = 'anonymous'
    video.loop = true
    video.muted = true
    video.playsInline = true

    let removed = false
    const show = () => {
      if (removed) return
      video.play()
      const tex = new THREE.VideoTexture(video)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = anisotropy
      tex.wrapS = THREE.RepeatWrapping
      tex.wrapT = THREE.RepeatWrapping
      applyFlip(tex, useAppStore.getState())
      videoTexRef.current = tex
      activeVideoElement = video

      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: useAppStore.getState().screenGlow,
        roughness: 0.15,
        metalness: 0,
      })
      patchScreenTone(mat)
      setVideoMaterial(mat)
    }
    video.addEventListener('canplay', () => {
      // Some recorders store no length. Jumping past the end makes the browser work it out.
      if (video.duration === Infinity) seek(video, 1e9).then(() => seek(video, 0)).then(show)
      else show()
    }, { once: true })

    return () => {
      removed = true
      video.pause()
      video.src = ''
      activeVideoElement = null
      if (videoTexRef.current) videoTexRef.current.dispose()
    }
  }, [videoUrl, anisotropy])

  useEffect(() => {
    if (videoTexRef.current) applyFlip(videoTexRef.current, { flipH, flipV })
  }, [flipH, flipV])

  const imageMatRef = useRef<{ mat: THREE.MeshStandardMaterial; tex: THREE.Texture } | null>(null)
  // Only matters while the wallpaper shows; null keeps a screenshot from reloading on a device change
  const wallpaperDevice = useAppStore((s) => (s.imageUrl ? null : s.deviceId))

  const imageMaterial = useMemo(() => {
    if (imageMatRef.current) {
      imageMatRef.current.tex.dispose()
      imageMatRef.current.mat.dispose()
      imageMatRef.current = null
    }
    // The scene only draws on demand, so ask for a frame once the image is ready
    const screen = DEVICES[wallpaperDevice ?? DEFAULT_DEVICE_ID].screenResolution
    const tex = imageUrl
      ? new THREE.TextureLoader().load(imageUrl, () => invalidate())
      : new THREE.CanvasTexture(drawWallpaper(screen.width, screen.height))
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = anisotropy
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    applyFlip(tex, { flipH, flipV })
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      // Screen glow lights the screen from within, so it reads as a lit display, not a print
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: useAppStore.getState().screenGlow,
      roughness: 0.15,
      metalness: 0,
    })
    patchScreenTone(mat)
    imageMatRef.current = { mat, tex }
    return mat
  }, [imageUrl, wallpaperDevice, flipH, flipV, anisotropy, invalidate])

  const material = videoMaterial ?? imageMaterial
  useEffect(() => {
    // Glow up to 100% swaps lit colour for emitted colour: at 100% the screen shows the
    // screenshot's own pixels with no glare from the room; above 100% it gets brighter
    if (material instanceof THREE.MeshStandardMaterial && material.emissiveMap) {
      const emitted = Math.min(screenGlow, 1)
      material.color.setScalar(1 - emitted)
      material.envMapIntensity = 1 - emitted
      // and no highlight from the key light: the glass layer carries reflections
      material.roughness = 0.15 + 0.85 * emitted
      material.emissiveIntensity = screenGlow
      setScreenEmitOnly(material, screenGlow >= 1)
    }
    invalidate()
  }, [material, screenGlow, invalidate])

  return material
}

function useSmudgeMaterial() {
  const glassSmudgeOpacity = useAppStore((s) => s.glassSmudgeOpacity)
  const isSmudgeEnabled = glassSmudgeOpacity > 0
  // Drawn the first time fingerprints are turned on
  const texture = useMemo(() => {
    if (!isSmudgeEnabled) return null
    const marks = new THREE.CanvasTexture(drawSmudges())
    marks.flipY = false
    return marks
  }, [isSmudgeEnabled])

  const material = useMemo(() => {
    if (!isSmudgeEnabled || !texture) return null
    return new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: glassSmudgeOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  }, [glassSmudgeOpacity, isSmudgeEnabled, texture])

  useEffect(() => () => {
    material?.dispose()
  }, [material])

  useEffect(() => () => {
    texture?.dispose()
  }, [texture])

  return material
}
function useBodyMaterial(
  originalMat: THREE.MeshStandardMaterial | undefined,
  colorHex: string | null
): THREE.MeshStandardMaterial | null {
  const prevRef = useRef<THREE.MeshStandardMaterial | null>(null)

  return useMemo(() => {
    if (prevRef.current && prevRef.current !== originalMat) {
      prevRef.current.dispose()
      prevRef.current = null
    }
    if (!originalMat || !colorHex) return originalMat ?? null

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: originalMat.roughness ?? 0.6,
      metalness: originalMat.metalness ?? 0.8,
      normalMap: originalMat.normalMap,
      // Preserve baked texture if the original has one (e.g. Nothing Phone back pattern)
      map: originalMat.map ?? null,
    })
    prevRef.current = mat
    return mat
  }, [originalMat, colorHex])
}

function useModelTransform(nodes: Record<string, THREE.Mesh>, baseScale: number) {
  return useMemo(() => {
    const box = new THREE.Box3()
    Object.values(nodes).forEach((node) => {
      if (!node?.geometry) return
      node.geometry.computeBoundingBox()
      if (node.geometry.boundingBox) {
        box.expandByPoint(node.geometry.boundingBox.min.clone().multiplyScalar(baseScale))
        box.expandByPoint(node.geometry.boundingBox.max.clone().multiplyScalar(baseScale))
      }
    })
    const size = new THREE.Vector3()
    box.getSize(size)
    const s = TARGET_HEIGHT / Math.max(size.x, size.y, size.z)
    const center = new THREE.Vector3()
    box.getCenter(center)
    return {
      scale: s * baseScale,
      offset: center.multiplyScalar(-s),
    }
  }, [nodes, baseScale])
}

// =====================================================
// Universal Device Model — driven by DeviceDefinition manifest
// =====================================================

interface DeviceGLTF {
  nodes: Record<string, THREE.Mesh>
  materials: Record<string, THREE.MeshStandardMaterial>
}

function DeviceRenderer({ manifest }: { manifest: DeviceMaterials }) {
  const deviceId = useAppStore((s) => s.deviceId)
  const device = DEVICES[deviceId]
  const { nodes, materials } = useGLTF(device.modelPath) as unknown as DeviceGLTF
  const smudgeMaterial = useSmudgeMaterial()
  const showReflection = useAppStore((s) => s.showReflection)
  const hideIsland = useAppStore((s) => s.hideIsland)
  const deviceColor = useAppStore((s) => s.deviceColor)
  const { scale, offset } = useModelTransform(nodes, device.modelScale)

  const screenMaterial = useScreenMaterial()

  const colorHex = device.colors[deviceColor] ?? null
  const frameMat = useBodyMaterial(
    manifest.frame ? materials[manifest.frame] : undefined,
    colorHex
  )
  const backPanelMat = useBodyMaterial(
    manifest.backPanel ? materials[manifest.backPanel] : undefined,
    colorHex
  )

  // Glass reflection material
  const glassMatRef = useRef<THREE.MeshStandardMaterial | null>(null)
  const glassMat = useMemo(() => {
    if (glassMatRef.current) {
      glassMatRef.current.dispose()
      glassMatRef.current = null
    }
    if (!showReflection || !manifest.glass) return null
    const mat = materials[manifest.glass]?.clone()
    if (!mat) return null
    mat.transparent = true
    mat.opacity = 0.25
    mat.roughness = 0.05
    mat.metalness = 0.9
    mat.envMapIntensity = 1.5
    glassMatRef.current = mat
    return mat
  }, [showReflection, materials, manifest.glass])

  // Frame finish: softens reflections on the metal parts by raising their roughness.
  // Polished keeps each model's own values; the base is remembered so switching back restores it.
  const frameFinish = useAppStore((s) => s.frameFinish)
  const invalidateFinish = useThree((s) => s.invalidate)
  useEffect(() => {
    const extra = frameFinish === 'matte' ? 0.45 : frameFinish === 'satin' ? 0.22 : 0
    const all = [...Object.values(materials), frameMat, backPanelMat]
    for (const mat of all) {
      if (!(mat instanceof THREE.MeshStandardMaterial) || mat === screenMaterial) continue
      if (mat.userData.finishBase === undefined) mat.userData.finishBase = mat.roughness
      if (mat.metalness < 0.5) continue
      mat.roughness = Math.min(1, mat.userData.finishBase + extra)
    }
    invalidateFinish()
  }, [frameFinish, materials, frameMat, backPanelMat, screenMaterial, invalidateFinish])

  // Build sets for island hiding
  const islandMaterials = useMemo(
    () => new Set(manifest.island?.materials ?? []),
    [manifest.island]
  )
  const islandNodes = useMemo(
    () => new Set(manifest.island?.nodes ?? []),
    [manifest.island]
  )
  const hidePatterns = useMemo(
    () => device.hideNodes ?? [],
    [device.hideNodes]
  )

  // Build material overrides map
  const materialOverrides = useMemo(() => {
    const map = new Map<string, THREE.Material | null>()
    map.set(manifest.screen, screenMaterial)
    if (manifest.glass) map.set(manifest.glass, showReflection ? glassMat : null)
    if (manifest.frame && frameMat) map.set(manifest.frame, frameMat)
    if (manifest.backPanel && backPanelMat) map.set(manifest.backPanel, backPanelMat)
    return map
  }, [manifest, screenMaterial, glassMat, frameMat, backPanelMat, showReflection])

  const rotation = useMemo(() => {
    const r = device.modelRotation ?? [0, 0, 0]
    return new THREE.Euler(r[0], r[1], r[2], 'YXZ')
  }, [device.modelRotation])

  return (
    <group rotation={rotation}>
      <group scale={scale} position={[offset.x, offset.y, offset.z]}>
        {Object.entries(nodes).map(([name, node]) => {
          if (!node.geometry) return null

          const originalMat = node.material as THREE.MeshStandardMaterial
          const matName = originalMat?.name

          // Hide nodes listed in device definition (substring match on node name or material name)
          if (hidePatterns.some(pattern =>
            name.includes(pattern) || (matName && matName.includes(pattern))
          )) return null

          // Hide island meshes
          if (hideIsland && (
            (matName && islandMaterials.has(matName)) || islandNodes.has(name)
          )) return null

          // Check for material override
          if (matName && materialOverrides.has(matName)) {
            const overrideMat = materialOverrides.get(matName)
            if (overrideMat === null) return null

            // Screen gets smudge overlay
            if (matName === manifest.screen) {
              return (
                <group key={name}>
                  <mesh geometry={node.geometry} material={overrideMat} castShadow />
                  {smudgeMaterial && (
                    <mesh geometry={node.geometry} material={smudgeMaterial} renderOrder={1} />
                  )}
                </group>
              )
            }

            return <mesh key={name} geometry={node.geometry} material={overrideMat} castShadow />
          }

          return <mesh key={name} geometry={node.geometry} material={originalMat} castShadow />
        })}
      </group>
    </group>
  )
}

// =====================================================
// Entry — reads device from store, passes manifest
// =====================================================

export function UniversalDeviceModel() {
  const deviceId = useAppStore((s) => s.deviceId)
  const device = DEVICES[deviceId]

  // Preload the model
  useEffect(() => {
    useGLTF.preload(device.modelPath)
  }, [device.modelPath])

  return <DeviceRenderer manifest={device.materials} />
}

// Preload the default device model
useGLTF.preload(DEVICES[DEFAULT_DEVICE_ID].modelPath)
