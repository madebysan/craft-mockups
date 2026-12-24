import { create } from 'zustand'
import {
  DEVICES,
  DEFAULT_DEVICE_ID,
  CAMERA_PRESETS,
  CAMERA,
  framePreset,
  type BackgroundType,
  type CameraPreset,
} from '../utils/constants'

export interface AppState {
  // Image / Video
  imageUrl: string | null
  videoUrl: string | null
  setVideo: (url: string) => void
  clearVideo: () => void

  // Multi-screenshot support
  screenshots: Array<{ file: File; url: string; name: string }>
  activeScreenshotIndex: number
  addScreenshots: (files: File[]) => void
  setActiveScreenshot: (index: number) => void
  removeScreenshot: (index: number) => void
  clearAllScreenshots: () => void

  // Device
  deviceId: string
  deviceColor: string
  setDevice: (id: string) => void
  setDeviceColor: (color: string) => void

  // Camera preset
  activePreset: CameraPreset | null
  setActivePreset: (preset: CameraPreset | null) => void

  // Background
  backgroundType: BackgroundType
  backgroundColor: string
  backgroundGradient: { from: string; to: string; angle: number } | null
  backgroundImageUrl: string | null
  setBackgroundType: (type: BackgroundType) => void
  setBackgroundColor: (color: string) => void
  setBackgroundGradient: (from: string, to: string, angle: number) => void
  setBackgroundImage: (file: File) => void
  setBackgroundImageUrl: (url: string) => void

  // Screen effects
  flipH: boolean
  flipV: boolean
  glassSmudgeOpacity: number
  setGlassSmudgeOpacity: (v: number) => void
  screenGlow: number
  setScreenGlow: (v: number) => void
  frameFinish: 'polished' | 'satin' | 'matte'
  setFrameFinish: (f: 'polished' | 'satin' | 'matte') => void
  // Finishing effects, applied by the angle-set renderer (npm run craft)
  sharpen: number
  bloom: number
  vignette: number
  grain: number
  tiltShift: number
  tiltShiftPosition: number
  tiltShiftAngle: number
  showReflection: boolean
  hideIsland: boolean

  // Surface & shadow
  showSurface: boolean
  shadowOpacity: number
  setShadowOpacity: (v: number) => void
  shadowBlur: number
  setShadowBlur: (v: number) => void
  shadowDistance: number
  showShadow: boolean
  shadowMode: 'standing' | 'flat'

  // Lighting
  envPreset: string
  setEnvPreset: (p: string) => void
  envIntensity: number
  setEnvIntensity: (v: number) => void
  keyLightIntensity: number
  setKeyLightIntensity: (v: number) => void
  keyLightAngle: number
  setKeyLightAngle: (v: number) => void
  keyLightHeight: number
  setKeyLightHeight: (v: number) => void
  envRotation: number
  setEnvRotation: (v: number) => void

  // Blur: one mode at a time, as in the Blur section
  blurMode: 'none' | 'lens' | 'tiltShift'
  setBlurMode: (m: 'none' | 'lens' | 'tiltShift') => void
  blurStrength: number
  setBlurStrength: (v: number) => void
  blurFocusRange: number
  setBlurFocusRange: (v: number) => void
  blurFocusMode: 'auto' | 'click'
  setBlurFocusMode: (m: 'auto' | 'click') => void
  blurFocus: [number, number, number] | null // clicked point, in scene units
  setBlurFocus: (p: [number, number, number] | null) => void
  setTiltShift: (v: number) => void
  setTiltShiftPosition: (v: number) => void
  setTiltShiftAngle: (v: number) => void

  // Effects list: an effect is in the list while its amount is above 0
  setEffect: (name: 'sharpen' | 'bloom' | 'vignette' | 'grain', v: number) => void
  mutedEffects: string[]

  // Export
  canvasSize: string
  setCanvasSize: (s: string) => void
  exportMultiplier: number
  setExportMultiplier: (m: number) => void
  exportFormat: 'png' | 'jpeg' | 'webp'
  setExportFormat: (f: 'png' | 'jpeg' | 'webp') => void
  jpegQuality: number
  setJpegQuality: (q: number) => void
  exportFilename: string
  exportTrigger: number
  triggerExport: () => void
  batchExportTrigger: number
  triggerBatchExport: () => void
  videoExportTrigger: number
  triggerVideoExport: () => void
  isRecording: boolean
  setIsRecording: (v: boolean) => void
  copyToClipboardTrigger: number
  triggerCopyToClipboard: () => void
  videoExportFps: number
  setVideoExportFps: (fps: number) => void
  videoExportQuality: 'max' | 'medium' | 'low'
  setVideoExportQuality: (q: 'max' | 'medium' | 'low') => void
  bulkExportProgress: string | null
  setBulkExportProgress: (msg: string | null) => void
  exportError: string | null // why the last export failed; cleared when the next one starts

  // Camera
  resetCameraTrigger: number
  triggerResetCamera: () => void
  cameraZoom: number
  setCameraZoom: (v: number) => void
  cameraRotateH: number
  setCameraRotateH: (v: number) => void
  cameraRotateV: number
  setCameraRotateV: (v: number) => void
  setCameraRotation: (h: number, v: number) => void
  cameraPanX: number
  setCameraPanX: (v: number) => void
  cameraPanY: number
  setCameraPanY: (v: number) => void
  cameraRoll: number
  setCameraRoll: (v: number) => void
  cameraFov: number
  setCameraFov: (v: number) => void

  // Settings presets
  savedPresets: Record<string, string> // slot name → JSON
  savePreset: (slot: string) => void
  loadPreset: (slot: string) => void
  copySettings: () => string
  pasteSettings: (json: string) => void
  resetToDefaults: () => void
}

const DEFAULT_BACKGROUND_GRADIENT = { from: '#d8d8d2', to: '#858781', angle: 180 }
const DEFAULT_BACKGROUND_COLOR = '#f2f2f2'

export const DEFAULT_SCENE_SETTINGS = {
  deviceId: DEFAULT_DEVICE_ID,
  deviceColor: DEVICES[DEFAULT_DEVICE_ID].defaultColor,
  activePreset: null as CameraPreset | null,
  backgroundType: 'solid' as BackgroundType,
  backgroundColor: DEFAULT_BACKGROUND_COLOR,
  backgroundGradient: DEFAULT_BACKGROUND_GRADIENT,
  backgroundImageUrl: null,
  flipH: false,
  flipV: false,
  glassSmudgeOpacity: 0,
  // The screen shows the screenshot's own colors instead of dimming with the room
  screenGlow: 1,
  frameFinish: 'satin' as const,
  sharpen: 0,
  bloom: 0,
  vignette: 0,
  grain: 0,
  tiltShift: 0,
  tiltShiftPosition: 0,
  tiltShiftAngle: 0,
  showReflection: true,
  hideIsland: false,
  showSurface: false,
  shadowOpacity: 0.3,
  shadowBlur: 4,
  shadowDistance: 0.5,
  showShadow: false,
  shadowMode: 'standing' as const,
  envPreset: 'studio',
  envIntensity: 1,
  keyLightIntensity: 1.4,
  keyLightAngle: -155,
  keyLightHeight: 12,
  envRotation: -90,
  blurMode: 'none' as const,
  blurStrength: 3,
  blurFocusRange: 0.3,
  blurFocusMode: 'auto' as const,
  blurFocus: null as [number, number, number] | null,
  mutedEffects: [] as string[],
  canvasSize: 'free',
  exportMultiplier: 4,
  exportFormat: 'png' as const,
  jpegQuality: 0.92,
  exportFilename: 'mockup',
  cameraZoom: CAMERA.zoom,
  cameraRotateH: CAMERA.rotateH,
  cameraRotateV: CAMERA.rotateV,
  cameraPanX: 0,
  cameraPanY: 0,
  cameraRoll: 0,
  cameraFov: CAMERA.fov as number,
}

/** The camera controls' numbers for an angle, so they follow as soon as it's picked */
function cameraValues(preset: CameraPreset, fov: number) {
  const { position: [x, y, z], target: [tx, ty, tz] } = framePreset(preset, fov)
  const [dx, dy, dz] = [x - tx, y - ty, z - tz]
  const round = (v: number) => Math.round(v * 100) / 100
  return {
    cameraZoom: round(Math.hypot(dx, dy, dz)),
    cameraRotateH: round((Math.atan2(dx, -dz) * 180) / Math.PI),
    cameraRotateV: round((Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI),
    cameraPanX: round(tx),
    cameraPanY: round(ty),
  }
}

export const useAppStore = create<AppState>((set) => ({
  // Image / Video
  imageUrl: null,
  videoUrl: null,
  setVideo: (url) =>
    set((state) => {
      if (state.videoUrl) URL.revokeObjectURL(state.videoUrl)
      // Keep imageUrl as fallback while video loads
      return { videoUrl: url }
    }),
  clearVideo: () =>
    set((state) => {
      if (state.videoUrl) URL.revokeObjectURL(state.videoUrl)
      return { videoFile: null, videoUrl: null }
    }),

  // Multi-screenshot support
  screenshots: [],
  activeScreenshotIndex: 0,
  addScreenshots: (files) =>
    set((state) => {
      const newScreenshots = files.map((file) => ({
        file,
        url: URL.createObjectURL(file),
        name: file.name.replace(/\.[^.]+$/, ''),
      }))
      const all = [...state.screenshots, ...newScreenshots]
      // Set the first new one as active image
      const activeIdx = state.screenshots.length
      const active = all[activeIdx]
      return {
        screenshots: all,
        activeScreenshotIndex: activeIdx,
        imageUrl: active.url,
        videoUrl: null,
      }
    }),
  setActiveScreenshot: (index) =>
    set((state) => {
      const s = state.screenshots[index]
      if (!s) return {}
      return {
        activeScreenshotIndex: index,
        imageUrl: s.url,
      }
    }),
  removeScreenshot: (index) =>
    set((state) => {
      const removed = state.screenshots[index]
      if (removed) URL.revokeObjectURL(removed.url)
      const newScreenshots = state.screenshots.filter((_, i) => i !== index)
      // Removing an earlier screenshot moves the active one down a place
      const kept = index < state.activeScreenshotIndex ? state.activeScreenshotIndex - 1 : state.activeScreenshotIndex
      const newIndex = Math.min(kept, newScreenshots.length - 1)
      const active = newScreenshots[newIndex]
      return {
        screenshots: newScreenshots,
        activeScreenshotIndex: Math.max(0, newIndex),
        imageUrl: active?.url ?? null,
      }
    }),
  clearAllScreenshots: () =>
    set((state) => {
      state.screenshots.forEach((s) => URL.revokeObjectURL(s.url))
      return {
        screenshots: [],
        activeScreenshotIndex: 0,
        imageUrl: null,
      }
    }),

  // Device
  deviceId: DEFAULT_SCENE_SETTINGS.deviceId,
  deviceColor: DEFAULT_SCENE_SETTINGS.deviceColor,
  setDevice: (id) => {
    const d = DEVICES[id]
    if (!d) return
    set({ deviceId: id, deviceColor: d.defaultColor })
  },
  setDeviceColor: (color) => set({ deviceColor: color }),

  // Camera preset
  activePreset: DEFAULT_SCENE_SETTINGS.activePreset,
  setActivePreset: (preset) => set((s) => ({ activePreset: preset, ...(preset && cameraValues(preset, s.cameraFov)) })),

  // Background
  backgroundType: DEFAULT_SCENE_SETTINGS.backgroundType,
  backgroundColor: DEFAULT_SCENE_SETTINGS.backgroundColor,
  backgroundGradient: DEFAULT_SCENE_SETTINGS.backgroundGradient,
  backgroundImageUrl: DEFAULT_SCENE_SETTINGS.backgroundImageUrl,
  setBackgroundType: (type) => set({ backgroundType: type }),
  setBackgroundColor: (color) => set({ backgroundColor: color, backgroundType: 'solid' }),
  setBackgroundGradient: (from, to, angle) =>
    set({ backgroundGradient: { from, to, angle }, backgroundType: 'gradient' }),
  // Uploaded backgrounds keep their object URL until the tab closes, so undo can bring them back
  setBackgroundImage: (file) =>
    set({ backgroundImageUrl: URL.createObjectURL(file), backgroundType: 'image' }),
  setBackgroundImageUrl: (url) => set({ backgroundImageUrl: url, backgroundType: 'image' }),

  // Screen effects
  flipH: DEFAULT_SCENE_SETTINGS.flipH,
  flipV: DEFAULT_SCENE_SETTINGS.flipV,
  glassSmudgeOpacity: DEFAULT_SCENE_SETTINGS.glassSmudgeOpacity,
  setGlassSmudgeOpacity: (v) => set({ glassSmudgeOpacity: v }),
  screenGlow: DEFAULT_SCENE_SETTINGS.screenGlow,
  setScreenGlow: (v) => set({ screenGlow: v }),
  frameFinish: DEFAULT_SCENE_SETTINGS.frameFinish,
  setFrameFinish: (f) => set({ frameFinish: f }),
  sharpen: DEFAULT_SCENE_SETTINGS.sharpen,
  bloom: DEFAULT_SCENE_SETTINGS.bloom,
  vignette: DEFAULT_SCENE_SETTINGS.vignette,
  grain: DEFAULT_SCENE_SETTINGS.grain,
  tiltShift: DEFAULT_SCENE_SETTINGS.tiltShift,
  tiltShiftPosition: DEFAULT_SCENE_SETTINGS.tiltShiftPosition,
  tiltShiftAngle: DEFAULT_SCENE_SETTINGS.tiltShiftAngle,
  showReflection: DEFAULT_SCENE_SETTINGS.showReflection,
  hideIsland: DEFAULT_SCENE_SETTINGS.hideIsland,

  // Surface & shadow (off by default for transparent exports)
  showSurface: DEFAULT_SCENE_SETTINGS.showSurface,
  shadowOpacity: DEFAULT_SCENE_SETTINGS.shadowOpacity,
  setShadowOpacity: (v) => set({ shadowOpacity: v }),
  shadowBlur: DEFAULT_SCENE_SETTINGS.shadowBlur,
  setShadowBlur: (v) => set({ shadowBlur: v }),
  shadowDistance: DEFAULT_SCENE_SETTINGS.shadowDistance,
  showShadow: DEFAULT_SCENE_SETTINGS.showShadow,
  shadowMode: DEFAULT_SCENE_SETTINGS.shadowMode,

  // Lighting (defaults to Studio theme)
  envPreset: DEFAULT_SCENE_SETTINGS.envPreset,
  setEnvPreset: (p) => set({ envPreset: p }),
  envIntensity: DEFAULT_SCENE_SETTINGS.envIntensity,
  setEnvIntensity: (v) => set({ envIntensity: v }),
  keyLightIntensity: DEFAULT_SCENE_SETTINGS.keyLightIntensity,
  setKeyLightIntensity: (v) => set({ keyLightIntensity: v }),
  keyLightAngle: DEFAULT_SCENE_SETTINGS.keyLightAngle,
  setKeyLightAngle: (v) => set({ keyLightAngle: v }),
  keyLightHeight: DEFAULT_SCENE_SETTINGS.keyLightHeight,
  setKeyLightHeight: (v) => set({ keyLightHeight: v }),
  envRotation: DEFAULT_SCENE_SETTINGS.envRotation,
  setEnvRotation: (v) => set({ envRotation: v }),

  // Blur
  blurMode: DEFAULT_SCENE_SETTINGS.blurMode,
  setBlurMode: (m) => set((s) => ({
    blurMode: m,
    // Tilt shift needs a strength to show anything
    tiltShift: m === 'tiltShift' && s.tiltShift === 0 ? 0.5 : s.tiltShift,
  })),
  blurStrength: DEFAULT_SCENE_SETTINGS.blurStrength,
  setBlurStrength: (v) => set({ blurStrength: v }),
  blurFocusRange: DEFAULT_SCENE_SETTINGS.blurFocusRange,
  setBlurFocusRange: (v) => set({ blurFocusRange: v }),
  blurFocusMode: DEFAULT_SCENE_SETTINGS.blurFocusMode,
  setBlurFocusMode: (m) => set({ blurFocusMode: m }),
  blurFocus: DEFAULT_SCENE_SETTINGS.blurFocus,
  setBlurFocus: (p) => set({ blurFocus: p }),
  setTiltShift: (v) => set({ tiltShift: v }),
  setTiltShiftPosition: (v) => set({ tiltShiftPosition: v }),
  setTiltShiftAngle: (v) => set({ tiltShiftAngle: v }),

  // Effects
  setEffect: (name, v) => set((s) => ({
    [name]: v,
    mutedEffects: s.mutedEffects.filter((n) => n !== name),
  })),
  mutedEffects: DEFAULT_SCENE_SETTINGS.mutedEffects,

  // Export
  canvasSize: DEFAULT_SCENE_SETTINGS.canvasSize,
  setCanvasSize: (s) => set({ canvasSize: s }),
  exportMultiplier: DEFAULT_SCENE_SETTINGS.exportMultiplier,
  setExportMultiplier: (m) => set({ exportMultiplier: m }),
  exportFormat: DEFAULT_SCENE_SETTINGS.exportFormat,
  setExportFormat: (f) => set({ exportFormat: f }),
  jpegQuality: DEFAULT_SCENE_SETTINGS.jpegQuality,
  setJpegQuality: (q) => set({ jpegQuality: q }),
  exportFilename: DEFAULT_SCENE_SETTINGS.exportFilename,
  exportTrigger: 0,
  triggerExport: () => set((s) => ({ exportTrigger: s.exportTrigger + 1 })),
  batchExportTrigger: 0,
  triggerBatchExport: () => set((s) => ({ batchExportTrigger: s.batchExportTrigger + 1 })),
  videoExportTrigger: 0,
  triggerVideoExport: () => set((s) => ({ videoExportTrigger: s.videoExportTrigger + 1 })),
  isRecording: false,
  setIsRecording: (v) => set({ isRecording: v }),
  copyToClipboardTrigger: 0,
  triggerCopyToClipboard: () => set((s) => ({ copyToClipboardTrigger: s.copyToClipboardTrigger + 1 })),
  videoExportFps: 60,
  setVideoExportFps: (fps) => set({ videoExportFps: fps }),
  videoExportQuality: 'max' as const,
  setVideoExportQuality: (q) => set({ videoExportQuality: q }),
  bulkExportProgress: null,
  setBulkExportProgress: (msg) => set({ bulkExportProgress: msg }),
  exportError: null,

  // Camera. Moving any camera control leaves the chosen angle.
  resetCameraTrigger: 0,
  triggerResetCamera: () =>
    set((s) => ({
      resetCameraTrigger: s.resetCameraTrigger + 1,
      activePreset: null,
      cameraZoom: DEFAULT_SCENE_SETTINGS.cameraZoom,
      cameraRotateH: DEFAULT_SCENE_SETTINGS.cameraRotateH,
      cameraRotateV: DEFAULT_SCENE_SETTINGS.cameraRotateV,
      cameraPanX: DEFAULT_SCENE_SETTINGS.cameraPanX,
      cameraPanY: DEFAULT_SCENE_SETTINGS.cameraPanY,
      cameraRoll: DEFAULT_SCENE_SETTINGS.cameraRoll,
      cameraFov: DEFAULT_SCENE_SETTINGS.cameraFov,
    })),
  cameraZoom: DEFAULT_SCENE_SETTINGS.cameraZoom,
  setCameraZoom: (v) => set({ cameraZoom: v, activePreset: null }),
  cameraRotateH: DEFAULT_SCENE_SETTINGS.cameraRotateH,
  setCameraRotateH: (v) => set({ cameraRotateH: v, activePreset: null }),
  cameraRotateV: DEFAULT_SCENE_SETTINGS.cameraRotateV,
  setCameraRotateV: (v) => set({ cameraRotateV: v, activePreset: null }),
  setCameraRotation: (h, v) => set({ cameraRotateH: h, cameraRotateV: v, activePreset: null }),
  cameraPanX: DEFAULT_SCENE_SETTINGS.cameraPanX,
  setCameraPanX: (v) => set({ cameraPanX: v, activePreset: null }),
  cameraPanY: DEFAULT_SCENE_SETTINGS.cameraPanY,
  setCameraPanY: (v) => set({ cameraPanY: v, activePreset: null }),
  cameraRoll: DEFAULT_SCENE_SETTINGS.cameraRoll,
  setCameraRoll: (v) => set({ cameraRoll: v, activePreset: null }),
  cameraFov: DEFAULT_SCENE_SETTINGS.cameraFov,
  setCameraFov: (v) => set({ cameraFov: v, activePreset: null }),

  // Settings presets
  savedPresets: {},
  savePreset: (slot) =>
    set((s) => {
      const json = serializeSettings(s)
      const saved = { ...s.savedPresets, [slot]: json }
      localStorage.setItem('craft-presets', JSON.stringify(saved))
      return { savedPresets: saved }
    }),
  loadPreset: (slot) =>
    set((s) => {
      const json = s.savedPresets[slot]
      if (!json) return {}
      return deserializeSettings(json)
    }),
  copySettings: (): string => {
    const s: AppState = useAppStore.getState()
    return serializeSettings(s)
  },
  pasteSettings: (json) => set(() => deserializeSettings(json)),
  resetToDefaults: () =>
    set((state) => {
      return {
        ...DEFAULT_SCENE_SETTINGS,
        resetCameraTrigger: state.resetCameraTrigger + 1,
        exportTrigger: state.exportTrigger,
        batchExportTrigger: state.batchExportTrigger,
        videoExportTrigger: state.videoExportTrigger,
        copyToClipboardTrigger: state.copyToClipboardTrigger,
      }
    }),
}))

// Keys to include in serialized settings. The camera preset and background
// image are handled separately in toSetup/fromSetup.
export const SETTINGS_KEYS = [
  'deviceId', 'deviceColor', 'backgroundType', 'backgroundColor',
  'backgroundGradient', 'flipH', 'flipV', 'glassSmudgeOpacity', 'screenGlow', 'frameFinish', 'showReflection',
  'sharpen', 'bloom', 'vignette', 'grain', 'tiltShift', 'tiltShiftPosition', 'tiltShiftAngle', 'hideIsland',
  'showSurface', 'showShadow', 'shadowOpacity', 'shadowBlur', 'shadowDistance', 'shadowMode',
  'envPreset', 'envIntensity', 'keyLightIntensity', 'keyLightAngle',
  'keyLightHeight', 'envRotation',
  'blurMode', 'blurStrength', 'blurFocusRange', 'blurFocusMode', 'blurFocus', 'mutedEffects',
  'canvasSize', 'exportMultiplier', 'exportFormat', 'jpegQuality', 'exportFilename',
  'videoExportFps', 'videoExportQuality',
  'cameraZoom', 'cameraRotateH', 'cameraRotateV',
  'cameraPanX', 'cameraPanY', 'cameraRoll', 'cameraFov',
] as const

const CAMERA_KEYS = ['cameraZoom', 'cameraRotateH', 'cameraRotateV', 'cameraPanX', 'cameraPanY', 'cameraRoll', 'cameraFov']

// Accepted from older copied settings and saved looks, then translated
const LEGACY_KEYS = ['dofEnabled', 'dofFocusDistance', 'dofBokehScale'] as const

/** Every key a setup (copied settings, saved look or automation setup file) may contain. */
export const SETUP_KEYS = [...SETTINGS_KEYS, 'cameraPreset', 'backgroundImageUrl', ...LEGACY_KEYS] as const

export function toSetup(state: AppState): Record<string, unknown> {
  const obj: Record<string, unknown> = {}
  for (const key of SETTINGS_KEYS) {
    obj[key] = state[key]
  }
  obj.cameraPreset = state.activePreset?.id ?? null
  // An uploaded background only lives in this tab, so only built-in images travel
  if (state.backgroundImageUrl && !state.backgroundImageUrl.startsWith('blob:')) {
    obj.backgroundImageUrl = state.backgroundImageUrl
  }
  return obj
}

export function fromSetup(obj: Record<string, unknown>): Partial<AppState> {
  const patch: Record<string, unknown> = {}
  for (const key of SETTINGS_KEYS) {
    if (key in obj) patch[key] = obj[key]
  }
  // A preset may name a device that's no longer offered (e.g. the removed iPad Pro)
  if (typeof patch.deviceId === 'string' && !DEVICES[patch.deviceId]) {
    delete patch.deviceId
    delete patch.deviceColor
  } else if (typeof patch.deviceId === 'string' && !('deviceColor' in patch)) {
    patch.deviceColor = DEVICES[patch.deviceId].defaultColor
  }
  if ('cameraPreset' in obj) {
    patch.activePreset = CAMERA_PRESETS.find((p) => p.id === obj.cameraPreset) ?? null
  } else if (CAMERA_KEYS.some((key) => key in obj)) {
    // Older setups have no cameraPreset; their camera values only apply with no preset active
    patch.activePreset = null
  }
  if (typeof obj.backgroundImageUrl === 'string' && !obj.backgroundImageUrl.startsWith('blob:')) {
    patch.backgroundImageUrl = obj.backgroundImageUrl
  }
  // The old preview-only radial blur becomes lens blur
  if (!('blurMode' in obj) && obj.dofEnabled === true) patch.blurMode = 'lens'
  return patch as Partial<AppState>
}

function serializeSettings(state: AppState): string {
  return JSON.stringify(toSetup(state), null, 2)
}

function deserializeSettings(json: string): Partial<AppState> {
  try {
    return fromSetup(JSON.parse(json))
  } catch {
    return {}
  }
}

// Load saved presets from localStorage on init
try {
  const saved = localStorage.getItem('craft-presets')
  if (saved) {
    useAppStore.setState({ savedPresets: JSON.parse(saved) })
  }
} catch { /* ignore */ }
