import { Suspense, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { UniversalDeviceModel } from '../scene/UniversalDeviceModel'
import { DeviceModel } from '../scene/DeviceModel'
import { SceneLighting } from '../scene/SceneLighting'
import { CameraControls } from '../scene/CameraControls'
import { BackgroundPlane } from '../scene/BackgroundPlane'
import { SurfaceShadow } from '../scene/SurfaceShadow'
import { FinishRenderer } from '../scene/FinishRenderer'
import { effectAmount, vignetteAlpha } from '../render/finish'
import { SceneInvalidator } from '../scene/SceneInvalidator'
import { ExportHandler } from '../hooks/useExportPNG'
import { useAppStore } from '../store/appStore'
import { CAMERA, PREVIEW_GRADIENT } from '../utils/constants'
import { handleDroppedFiles } from '../utils/fileHandling'

// Grey noise for the grain preview; exports add real per-pixel noise of the same strength
const GRAIN_IMAGE = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.95' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`

export function Viewport() {
  const [dragOver, setDragOver] = useState(false)
  const backgroundType = useAppStore((s) => s.backgroundType)
  const backgroundColor = useAppStore((s) => s.backgroundColor)
  const backgroundGradient = useAppStore((s) => s.backgroundGradient)
  const backgroundImageUrl = useAppStore((s) => s.backgroundImageUrl)
  const videoUrl = useAppStore((s) => s.videoUrl)
  const isRecording = useAppStore((s) => s.isRecording)
  const gradient = { ...PREVIEW_GRADIENT, ...backgroundGradient }
  // Vignette and grain cover the background too, so the preview draws them over the canvas
  const vignette = useAppStore((s) => effectAmount(s, 'vignette'))
  const grain = useAppStore((s) => effectAmount(s, 'grain'))
  const viewportBackground =
    backgroundType === 'transparent'
      ? {
          backgroundImage:
            'linear-gradient(45deg, #2a2a2a 25%, transparent 25%), linear-gradient(-45deg, #2a2a2a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2a2a2a 75%), linear-gradient(-45deg, transparent 75%, #2a2a2a 75%)',
          backgroundSize: '20px 20px',
          backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
          backgroundColor: '#0b0b0b',
        }
      : backgroundType === 'gradient'
        ? {
            backgroundImage: `linear-gradient(${gradient.angle}deg, ${gradient.from}, ${gradient.to})`,
          }
        : backgroundType === 'image' && backgroundImageUrl
          ? {
              backgroundImage: `url(${backgroundImageUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : { backgroundColor }

  return (
    <div
      role="region"
      aria-label="3D preview viewport"
      className={`flex-1 h-full relative transition-colors ${
        dragOver ? 'ring-2 ring-inset ring-[var(--craft-focus)]' : ''
      }`}
      style={viewportBackground}
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        handleDroppedFiles(e.dataTransfer.files)
      }}
    >
      <Canvas
        shadows
        // A recording only gets a frame when one is drawn, so keep drawing while the camera rests
        frameloop={videoUrl || isRecording ? 'always' : 'demand'}
        dpr={[1, 2]}
        camera={{
          fov: CAMERA.fov,
          position: CAMERA.position,
          near: 0.1,
          far: 100,
        }}
        gl={{
          preserveDrawingBuffer: true,
          alpha: true,
          premultipliedAlpha: false,
          antialias: true,
          // The shared passes tone-map (Neutral); the canvas itself must not
          toneMapping: 0,
        }}
        style={{ background: 'transparent' }}
      >
        <BackgroundPlane />
        <SceneInvalidator />
        <SceneLighting />
        <Suspense fallback={<DeviceModel />}>
          <UniversalDeviceModel />
        </Suspense>
        <SurfaceShadow />

        <CameraControls />
        <FinishRenderer />
        <ExportHandler />
      </Canvas>
      {vignette > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: `radial-gradient(circle farthest-corner at center, rgba(0,0,0,0) 55%, rgba(0,0,0,${vignetteAlpha(vignette)}) 100%)` }}
        />
      )}
      {grain > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: GRAIN_IMAGE, opacity: Math.min(0.6, grain * 0.35) }}
        />
      )}
      {dragOver && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-[rgba(250,249,246,0.08)]">
          <p className="craft-surface px-4 py-3 text-[13px] text-[var(--craft-ink)]">
            Drop image or video
          </p>
        </div>
      )}
    </div>
  )
}
