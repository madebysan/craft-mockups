import { useAppStore } from '../store/appStore'
import { BACKGROUND_IMAGES, ENV_PRESETS, type CameraPreset } from './constants'

const between = (min: number, max: number) => min + Math.random() * (max - min)

export function shuffleCamera() {
  // Mostly the whole device, sometimes a close-up; always turned enough to show its edge
  const closeUp = Math.random() < 0.3
  const zoom = closeUp ? between(7, 9.5) : between(13.5, 17)
  const rotH = Math.round(between(15, 42)) * (Math.random() < 0.5 ? -1 : 1)
  const rotV = Math.round(between(-12, 28))
  const roll = Math.round(between(-10, 10))
  const panX = between(-0.3, 0.3)
  const panY = closeUp ? between(-1.8, 1.8) : between(-0.2, 0.2)

  // Convert spherical to cartesian for smooth animation via activePreset
  const h = (rotH * Math.PI) / 180
  const v = (rotV * Math.PI) / 180
  const position: [number, number, number] = [
    zoom * Math.sin(h) * Math.cos(v) + panX,
    zoom * Math.sin(v) + panY,
    -zoom * Math.cos(h) * Math.cos(v),
  ]
  const target: [number, number, number] = [panX, panY, 0]

  // Create a synthetic preset — the animation system in CameraControls
  // will smoothly transition to this position
  const preset: CameraPreset = {
    id: `shuffle-${Date.now()}`,
    name: 'Shuffle',
    category: 'product',
    position,
    target,
  }

  useAppStore.setState({ cameraRoll: roll })
  useAppStore.getState().setActivePreset(preset)
}

// Subtle gradient palettes — base color + slightly lighter/darker variant
// Inspired by mockup backgrounds: soft radial feel via linear gradient
const SUBTLE_PALETTES = [
  // Dark tones
  { from: '#1a1a2e', to: '#0f0f1a' },
  { from: '#1e1e2e', to: '#141420' },
  { from: '#1c1c28', to: '#101018' },
  { from: '#0d1b2a', to: '#051220' },
  { from: '#1b2838', to: '#0e1a28' },
  { from: '#2a1a2e', to: '#1a0e1e' },
  { from: '#1a2e1a', to: '#0e1e0e' },
  { from: '#2e2a1a', to: '#1e1a0e' },
  // Medium tones
  { from: '#2d3748', to: '#1a202c' },
  { from: '#374151', to: '#1f2937' },
  { from: '#3b3054', to: '#251e38' },
  { from: '#2c3e50', to: '#1a252f' },
  { from: '#34495e', to: '#2c3e50' },
  { from: '#4a3f5c', to: '#2e2640' },
  // Light tones
  { from: '#f5f5f7', to: '#e8e8ec' },
  { from: '#fafafa', to: '#eeeeee' },
  { from: '#f0f0f5', to: '#dddde5' },
  { from: '#e8eaf0', to: '#d0d4de' },
  { from: '#f5f0eb', to: '#e8e0d8' },
  { from: '#eef2f7', to: '#dce4ee' },
  // Color-tinted
  { from: '#1e293b', to: '#0f172a' },
  { from: '#312e81', to: '#1e1b4b' },
  { from: '#7c3aed', to: '#4c1d95' },
  { from: '#0891b2', to: '#065666' },
  { from: '#059669', to: '#064e3b' },
  { from: '#d97706', to: '#92400e' },
  { from: '#dc2626', to: '#7f1d1d' },
  { from: '#db2777', to: '#831843' },
]

// Rotate: solid → gradient → image → solid → ...
let bgCycleIndex = 0

export function shuffleBackground() {
  const type = bgCycleIndex % 3
  bgCycleIndex++

  if (type === 0) {
    // Solid — dark or light
    const solids = ['#0a0a0a', '#111111', '#1a1a1a', '#1e1e2e', '#f5f5f7', '#ffffff', '#fafafa', '#e8eaf0']
    const color = solids[Math.floor(Math.random() * solids.length)]
    useAppStore.setState({ backgroundType: 'solid', backgroundColor: color })
  } else if (type === 1) {
    // Subtle gradient
    const palette = SUBTLE_PALETTES[Math.floor(Math.random() * SUBTLE_PALETTES.length)]
    const angle = [135, 145, 155, 160, 170, 180][Math.floor(Math.random() * 6)]
    useAppStore.setState({
      backgroundType: 'gradient',
      backgroundGradient: { from: palette.from, to: palette.to, angle },
    })
  } else {
    // Background image
    const img = BACKGROUND_IMAGES[Math.floor(Math.random() * BACKGROUND_IMAGES.length)]
    useAppStore.setState({
      backgroundType: 'image',
      backgroundImageUrl: img.path,
    })
  }
}

function shuffleLights() {
  const envPreset = ENV_PRESETS[Math.floor(Math.random() * ENV_PRESETS.length)]
  const envIntensity = Math.round(between(0.7, 1.8) * 10) / 10
  const keyLightIntensity = Math.round(Math.random() * 2 * 10) / 10
  const keyLightAngle = Math.round((Math.random() - 0.5) * 360 / 15) * 15
  const keyLightHeight = Math.round((2 + Math.random() * 10) * 10) / 10
  const envRotation = Math.round((Math.random() - 0.5) * 360 / 15) * 15

  useAppStore.setState({
    envPreset,
    envIntensity,
    keyLightIntensity,
    keyLightAngle,
    keyLightHeight,
    envRotation,
  })
}

function shuffleShadow() {
  // On the floor only: the wall shadow falls far from the device at these angles
  const showShadow = Math.random() < 0.3
  const shadowMode = 'flat' as const
  const shadowOpacity = Math.round(between(0.1, 0.35) * 100) / 100
  const shadowBlur = Math.round(between(8, 32))

  useAppStore.setState({
    showShadow,
    shadowMode,
    shadowOpacity,
    shadowBlur,
  })
}

/** New light and shadow together, since they read as one thing */
export function shuffleLight() {
  shuffleLights()
  shuffleShadow()
}

/** A whole new scene in one go: camera, background, light and shadow. Undo takes it back as one step. */
export function shuffleAll() {
  shuffleCamera()
  shuffleBackground()
  shuffleLight()
}
