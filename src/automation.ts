/**
 * Automation commands for driving Craft from a script (see scripts/craft.mjs).
 * Installed only when the page URL has ?automation, and exposed as window.craft.
 * main.tsx imports this first so load tracking starts before the scene requests anything.
 * Exports reuse the Export buttons' own code paths; the script catches the download.
 */
import * as THREE from 'three'
import { useAppStore, toSetup, fromSetup, SETUP_KEYS } from './store/appStore'
import {
  DEVICES,
  DEVICE_IDS,
  CAMERA,
  CAMERA_PRESETS,
  CANVAS_SIZES,
  ENV_PRESETS,
  GRADIENT_PRESETS,
  BACKGROUND_IMAGES,
} from './utils/constants'
import { handleDroppedFiles } from './utils/fileHandling'
import { beginFrames, renderFrame, endFrames, renderShot } from './render/finish'

export interface MediaFile {
  name: string
  type: string
  base64: string
}

type ExportKind = 'image' | 'video' | 'angles'


// Count loads in flight (models, HDRIs, screen and background textures all go
// through three's default loading manager) so we know when the scene has settled.
let pendingLoads = 0
let lastChangeAt = 0

function trackLoads() {
  const manager = THREE.DefaultLoadingManager
  const itemStart = manager.itemStart.bind(manager)
  const itemEnd = manager.itemEnd.bind(manager)
  manager.itemStart = (url) => {
    pendingLoads++
    itemStart(url)
  }
  manager.itemEnd = (url) => {
    pendingLoads = Math.max(0, pendingLoads - 1)
    itemEnd(url)
  }
}

function markChanged() {
  lastChangeAt = performance.now()
}

function toFile({ name, type, base64 }: MediaFile): File {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return new File([bytes], name, { type })
}

const READ_TIMEOUT_MS = 60_000

const unreadable = (file: File) => new Error(`Could not read ${file.name}`)

// Three draws a blank or half screen for an image that doesn't fully decode, so check first.
// Decoding to a bitmap is stricter than an <img>, which also loads damaged files.
async function checkImage(file: File) {
  const bitmap = await createImageBitmap(file).catch(() => { throw unreadable(file) })
  bitmap.close()
}

async function checkVideo(file: File) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const video = document.createElement('video')
  const url = URL.createObjectURL(file)
  try {
    await new Promise<void>((resolve, reject) => {
      // A recording with sound but an unsupported picture still plays, with no size
      video.oncanplay = () => (video.videoWidth ? resolve() : reject(unreadable(file)))
      video.onerror = () => reject(unreadable(file))
      timer = setTimeout(() => reject(unreadable(file)), READ_TIMEOUT_MS)
      video.preload = 'auto'
      video.src = url
    })
  } finally {
    clearTimeout(timer)
    video.oncanplay = video.onerror = null
    video.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

const isNumber = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const isColor = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

function catalog() {
  return {
    devices: DEVICE_IDS.map((id) => ({
      id,
      name: DEVICES[id].name,
      colors: Object.keys(DEVICES[id].colors),
      defaultColor: DEVICES[id].defaultColor,
    })),
    cameraPresets: CAMERA_PRESETS.map((p) => ({ id: p.id, category: p.category })),
    canvasSizes: CANVAS_SIZES.map((s) => ({ id: s.id, name: s.name, width: s.width, height: s.height })),
    envPresets: [...ENV_PRESETS],
    gradients: GRADIENT_PRESETS,
    backgroundImages: BACKGROUND_IMAGES.map((b) => ({ id: b.id, name: b.name, url: b.path })),
    backgroundTypes: ['transparent', 'solid', 'gradient', 'image'],
    exportFormats: ['png', 'jpeg', 'webp'],
    blurModes: ['none', 'lens', 'tiltShift'],
    effects: ['sharpen', 'bloom', 'vignette', 'grain'],
    frameFinishes: ['polished', 'satin', 'matte'],
    exportMultipliers: [1, 2, 4],
    videoExportFps: [30, 60],
    videoExportQuality: ['max', 'medium', 'low'],
    setupKeys: [...SETUP_KEYS],
  }
}

/** Returns a list of problems; empty means the setup can be applied. */
function validateSetup(setup: Record<string, unknown>): string[] {
  const errors: string[] = []
  const known = new Set<string>(SETUP_KEYS)
  for (const key of Object.keys(setup)) {
    if (!known.has(key)) errors.push(`Unknown key "${key}"`)
  }
  const deviceId = (setup.deviceId as string) ?? useAppStore.getState().deviceId
  if ('deviceId' in setup && !(DEVICE_IDS as readonly string[]).includes(setup.deviceId as string)) {
    errors.push(`deviceId must be one of ${DEVICE_IDS.join(', ')}`)
  } else if ('deviceColor' in setup && !(setup.deviceColor as string in (DEVICES[deviceId]?.colors ?? {}))) {
    errors.push(`deviceColor for ${deviceId} must be one of ${Object.keys(DEVICES[deviceId].colors).join(', ')}`)
  }
  const oneOf = (key: string, values: readonly unknown[]) => {
    if (key in setup && !values.includes(setup[key])) {
      errors.push(`${key} must be one of ${values.map((v) => (v === null ? 'null' : v)).join(', ')}`)
    }
  }
  oneOf('backgroundType', ['transparent', 'solid', 'gradient', 'image'])
  oneOf('shadowMode', ['standing', 'flat'])
  oneOf('frameFinish', ['polished', 'satin', 'matte'])
  oneOf('blurMode', ['none', 'lens', 'tiltShift'])
  oneOf('blurFocusMode', ['auto', 'click'])
  if ('mutedEffects' in setup && !(Array.isArray(setup.mutedEffects) && setup.mutedEffects.every((n) => typeof n === 'string'))) {
    errors.push('mutedEffects must be a list of effect names')
  }
  if ('blurFocus' in setup && setup.blurFocus !== null
    && !(Array.isArray(setup.blurFocus) && setup.blurFocus.length === 3 && setup.blurFocus.every(isNumber))) {
    errors.push('blurFocus must be null or [x, y, z]')
  }
  oneOf('envPreset', ENV_PRESETS)
  oneOf('canvasSize', CANVAS_SIZES.map((s) => s.id))
  oneOf('exportFormat', ['png', 'jpeg', 'webp'])
  oneOf('exportMultiplier', [1, 2, 4])
  oneOf('videoExportFps', [30, 60])
  oneOf('videoExportQuality', ['max', 'medium', 'low'])
  oneOf('cameraPreset', [null, ...CAMERA_PRESETS.map((p) => p.id)])
  if ('backgroundColor' in setup && !isColor(setup.backgroundColor)) errors.push('backgroundColor must be a #rrggbb colour')
  if ('backgroundGradient' in setup) {
    const g = setup.backgroundGradient as { from?: unknown; to?: unknown; angle?: unknown } | null
    if (!g || !isColor(g.from) || !isColor(g.to) || !isNumber(g.angle)) {
      errors.push('backgroundGradient must be { "from": "#rrggbb", "to": "#rrggbb", "angle": number }')
    }
  }
  for (const key of ['flipH', 'flipV', 'showReflection', 'hideIsland', 'showSurface', 'showShadow', 'dofEnabled']) {
    if (key in setup && typeof setup[key] !== 'boolean') errors.push(`${key} must be true or false`)
  }
  for (const key of [
    'glassSmudgeOpacity', 'screenGlow', 'shadowOpacity', 'sharpen', 'bloom', 'vignette', 'grain',
    'tiltShift', 'tiltShiftPosition', 'tiltShiftAngle', 'blurStrength', 'blurFocusRange', 'shadowBlur', 'shadowDistance', 'envIntensity',
    'keyLightIntensity', 'keyLightAngle', 'keyLightHeight', 'envRotation', 'dofFocusDistance',
    'dofBokehScale', 'jpegQuality', 'cameraZoom', 'cameraRotateH', 'cameraRotateV',
    'cameraPanX', 'cameraPanY', 'cameraRoll', 'cameraFov',
  ]) {
    if (key in setup && !isNumber(setup[key])) errors.push(`${key} must be a number`)
  }
  if ('exportFilename' in setup && typeof setup.exportFilename !== 'string') errors.push('exportFilename must be text')
  if ('backgroundImageUrl' in setup && setup.backgroundImageUrl !== null && typeof setup.backgroundImageUrl !== 'string') {
    errors.push('backgroundImageUrl must be a URL or null')
  }
  return errors
}

function applySetup(setup: Record<string, unknown>) {
  const errors = validateSetup(setup)
  if (errors.length) throw new Error(`Invalid setup:\n- ${errors.join('\n- ')}`)
  useAppStore.setState(fromSetup(setup))
  markChanged()
}

function resetSetup() {
  useAppStore.getState().resetToDefaults()
  markChanged()
}

/** Rejects, leaving the scene as it was, if the browser can't read one of the files. */
async function loadMedia(media: MediaFile[]) {
  const files = media.map(toFile)
  for (const file of files) await (file.type.startsWith('video/') ? checkVideo(file) : checkImage(file))
  const state = useAppStore.getState()
  state.clearVideo()
  state.clearAllScreenshots()
  handleDroppedFiles(files)
  markChanged()
  const after = useAppStore.getState()
  return { video: !!after.videoUrl, screenshots: after.screenshots.map((s) => s.name) }
}

function selectScreenshot(index: number) {
  const state = useAppStore.getState()
  if (!state.screenshots[index]) throw new Error(`No screenshot at index ${index}`)
  state.setActiveScreenshot(index)
  markChanged()
}

async function setBackgroundImage(media: MediaFile) {
  const file = toFile(media)
  await checkImage(file)
  useAppStore.getState().setBackgroundImage(file)
  markChanged()
}

async function status() {
  // Imported late: the scene module starts loading the default model as soon as it's evaluated
  const { isExporting } = await import('./hooks/useExportPNG')
  const state = useAppStore.getState()
  return {
    pendingLoads,
    busy: isExporting(),
    exportError: state.exportError,
    video: !!state.videoUrl,
    image: !!state.imageUrl,
    screenshots: state.screenshots.map((s) => s.name),
    activeScreenshotIndex: state.activeScreenshotIndex,
  }
}

/** Resolves once nothing is loading, a video can play, the camera has finished moving and a few frames have drawn. */
async function waitUntilReady(timeoutMs = 60_000) {
  const deadline = performance.now() + timeoutMs
  // Imported late: the scene module starts loading the default model as soon as it's evaluated
  const scene = await import('./scene/UniversalDeviceModel')
  let quietFrames = 0
  while (quietFrames < 5) {
    if (performance.now() > deadline) {
      throw new Error(`Scene not ready after ${timeoutMs} ms (${pendingLoads} loads pending)`)
    }
    await nextFrame()
    const settling = performance.now() - lastChangeAt < CAMERA.animationDuration + 150
    // Videos don't go through three's loading manager
    const videoPending = !!useAppStore.getState().videoUrl && !scene.activeVideoElement
    quietFrames = pendingLoads === 0 && !videoPending && !settling ? quietFrames + 1 : 0
  }
}

let starting = false

/** Starts an export; the file arrives as a browser download. */
async function startExport(kind: ExportKind) {
  if (starting) throw new Error('Another export is still running')
  starting = true
  try {
    if ((await status()).busy) throw new Error('Another export is still running')
    const state = useAppStore.getState()
    if (kind === 'video') {
      if (!state.videoUrl) throw new Error('Video export needs a video loaded')
      state.triggerExport()
    } else if (kind === 'image') {
      if (state.videoUrl) throw new Error('A video is loaded; use the video export')
      state.triggerExport()
    } else {
      state.triggerBatchExport()
    }
    await nextFrame() // the export starts in an effect
  } finally {
    starting = false
  }
  return { videoDurationMs: kind === 'video' ? await videoDurationMs() : 0 }
}

async function videoDurationMs() {
  // Imported late: the scene module starts loading the default model as soon as it's evaluated
  const { activeVideoElement } = await import('./scene/UniversalDeviceModel')
  return activeVideoElement && Number.isFinite(activeVideoElement.duration) ? activeVideoElement.duration * 1000 : 5000
}


function installAutomation() {
  trackLoads()
  markChanged()
  const api = {
    version: 1,
    catalog,
    getSetup: () => toSetup(useAppStore.getState()),
    validateSetup,
    applySetup,
    resetSetup,
    loadMedia,
    selectScreenshot,
    setBackgroundImage,
    status,
    waitUntilReady,
    startExport,
    renderShot,
    beginFrames,
    renderFrame,
    endFrames,
  }
  ;(window as unknown as { craft: typeof api }).craft = api
}

if (new URLSearchParams(window.location.search).has('automation')) installAutomation()
