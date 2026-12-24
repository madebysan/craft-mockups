// =============================================================
// Device Definitions
// =============================================================

export interface DeviceMaterials {
  screen: string
  glass?: string
  frame?: string
  backPanel?: string
  island?: {
    materials: string[]
    nodes: string[]
  }
}

export interface DeviceDefinition {
  id: string
  name: string
  // Physical dimensions in scene units (1 unit ≈ 20mm)
  width: number
  height: number
  depth: number
  cornerRadius: number
  screenInset: number
  screenResolution: { width: number; height: number }
  screenAspect: number
  colors: Record<string, string>
  defaultColor: string
  modelPath: string
  modelScale: number
  modelRotation?: [number, number, number] // euler angles in radians to face screen toward camera
  hideNodes?: string[] // node names to hide (e.g., Apple Pencil)
  materials: DeviceMaterials
}

export const DEVICES: Record<string, DeviceDefinition> = {
  'iphone-17-pro': {
    id: 'iphone-17-pro',
    name: 'iPhone 17 Pro',
    width: 3.595,
    height: 7.5,
    depth: 0.44,
    cornerRadius: 0.55,
    screenInset: 0.15,
    screenResolution: { width: 1206, height: 2622 },
    screenAspect: 1206 / 2622,
    colors: {
      'Silver': '#c9ccd0',
    },
    defaultColor: 'Silver',
    modelPath: '/models/iphone-17-pro.glb',
    modelScale: 1,
    // Baked so the screen faces -Z, no rotation needed
    materials: {
      screen: 'OLED',
      glass: 'Glass',
    },
  },
  'ipad-pro-13': {
    id: 'ipad-pro-13',
    name: 'iPad Pro 13"',
    width: 10.775,
    height: 14.08,
    depth: 0.255,
    cornerRadius: 0.7,
    screenInset: 0.3,
    screenResolution: { width: 2064, height: 2752 },
    screenAspect: 2064 / 2752,
    colors: {
      'Silver': '#d9dadc',
    },
    defaultColor: 'Silver',
    modelPath: '/models/ipad-pro-13.glb',
    modelScale: 1,
    materials: {
      screen: 'otqLWQuZkhmipQs',
    },
  },
  'macbook-air-15': {
    id: 'macbook-air-15',
    name: 'MacBook Air 15"',
    width: 17.02,
    height: 11.88,
    depth: 0.45,
    cornerRadius: 0.3,
    screenInset: 0.3,
    screenResolution: { width: 2880, height: 1864 },
    screenAspect: 2880 / 1864,
    colors: {
      'Space Gray': '#6b6b70',
    },
    defaultColor: 'Space Gray',
    modelPath: '/models/macbook-air-15.glb',
    modelScale: 1,
    materials: {
      screen: 'VNZklasZKSWjWUk',
    },
  },
  'apple-watch-ultra-2': {
    id: 'apple-watch-ultra-2',
    name: 'Apple Watch Ultra 2',
    width: 2.2,
    height: 2.45,
    depth: 0.72,
    cornerRadius: 0.45,
    screenInset: 0.1,
    screenResolution: { width: 410, height: 502 },
    screenAspect: 410 / 502,
    colors: {
      'Titanium': '#c8c8c4',
    },
    defaultColor: 'Titanium',
    modelPath: '/models/apple-watch-ultra-2.glb',
    modelScale: 1,
    materials: {
      screen: 'edYkGGAdRWeopLP',
    },
  },
  'galaxy-s25-ultra': {
    id: 'galaxy-s25-ultra',
    name: 'Galaxy S25 Ultra',
    width: 3.88,
    height: 8.14,
    depth: 0.41,
    cornerRadius: 0.3,
    screenInset: 0.1,
    screenResolution: { width: 1440, height: 3120 },
    screenAspect: 1440 / 3120,
    colors: {
      'Titanium Black': '#2a2a2c',
    },
    defaultColor: 'Titanium Black',
    modelPath: '/models/galaxy-s25-ultra.glb',
    modelScale: 1,
    materials: {
      screen: 'Display_ActiveArea',
    },
  },
  'galaxy-s26-ultra': {
    id: 'galaxy-s26-ultra',
    name: 'Galaxy S26 Ultra',
    width: 3.9,
    height: 8.18,
    depth: 0.4,
    cornerRadius: 0.35,
    screenInset: 0.1,
    screenResolution: { width: 1440, height: 3120 },
    screenAspect: 1440 / 3120,
    colors: {
      'Black': '#1c1c1e',
    },
    defaultColor: 'Black',
    modelPath: '/models/galaxy-s26-ultra.glb',
    modelScale: 1,
    materials: {
      screen: 'Material_173',
    },
  },
  'iphone-18-pro-max': {
    id: 'iphone-18-pro-max',
    name: 'iPhone 18 Pro Max',
    width: 3.9,
    height: 8.15,
    depth: 0.44,
    cornerRadius: 0.5,
    screenInset: 0.1,
    screenResolution: { width: 1320, height: 2868 },
    screenAspect: 1320 / 2868,
    colors: {
      'Burgundy': '#4a1f26',
    },
    defaultColor: 'Burgundy',
    modelPath: '/models/iphone-18-pro-max.glb',
    modelScale: 1,
    materials: {
      screen: 'OLED',
    },
  },
  'iphone-duo-open': {
    id: 'iphone-duo-open',
    name: 'iPhone Duo (open)',
    width: 8.3,
    height: 5.9,
    depth: 0.25,
    cornerRadius: 0.4,
    screenInset: 0.1,
    screenResolution: { width: 2048, height: 1440 },
    screenAspect: 2048 / 1440,
    colors: {
      'Black': '#1c1c1e',
    },
    defaultColor: 'Black',
    modelPath: '/models/iphone-duo-open.glb',
    modelScale: 1,
    materials: {
      screen: 'CraftScreen',
    },
  },
  'iphone-duo-half': {
    id: 'iphone-duo-half',
    name: 'iPhone Duo (half open)',
    width: 5.9,
    height: 5.9,
    depth: 0.5,
    cornerRadius: 0.4,
    screenInset: 0.1,
    screenResolution: { width: 2048, height: 1440 },
    screenAspect: 2048 / 1440,
    colors: {
      'Black': '#1c1c1e',
    },
    defaultColor: 'Black',
    modelPath: '/models/iphone-duo-half.glb',
    modelScale: 1,
    materials: {
      screen: 'CraftScreen',
    },
  },
  'rugged-phone': {
    id: 'rugged-phone',
    name: 'Rugged Phone',
    width: 4.2,
    height: 8.3,
    depth: 0.65,
    cornerRadius: 0.4,
    screenInset: 0.1,
    screenResolution: { width: 1080, height: 1916 },
    screenAspect: 1080 / 1916,
    colors: {
      'Black': '#1f1f1f',
    },
    defaultColor: 'Black',
    modelPath: '/models/rugged-phone.glb',
    modelScale: 1,
    materials: {
      screen: 'CraftScreen',
    },
  },
  'macbook-air': {
    id: 'macbook-air',
    name: 'MacBook Air',
    width: 15.2,
    height: 10.75,
    depth: 0.57,
    cornerRadius: 0.3,
    screenInset: 0.1,
    screenResolution: { width: 2560, height: 1664 },
    screenAspect: 2560 / 1664,
    colors: {
      'Midnight': '#2e3642',
    },
    defaultColor: 'Midnight',
    modelPath: '/models/macbook-air.glb',
    modelScale: 1,
    materials: {
      screen: 'CraftScreen',
    },
  },
  'dell-latitude-5400': {
    id: 'dell-latitude-5400',
    name: 'Dell Latitude 5400',
    width: 16.1,
    height: 10.8,
    depth: 0.98,
    cornerRadius: 0.3,
    screenInset: 0.1,
    screenResolution: { width: 1920, height: 1120 },
    screenAspect: 1920 / 1120,
    colors: {
      'Gray': '#5a5c60',
    },
    defaultColor: 'Gray',
    modelPath: '/models/dell-latitude-5400.glb',
    modelScale: 1,
    materials: {
      screen: 'CraftScreen',
    },
  },
  'hp-elitebook': {
    id: 'hp-elitebook',
    name: 'HP EliteBook',
    width: 19.2,
    height: 12.8,
    depth: 1.7,
    cornerRadius: 0.3,
    screenInset: 0.1,
    screenResolution: { width: 1920, height: 1152 },
    screenAspect: 1920 / 1152,
    colors: {
      'Silver': '#b8b9bb',
    },
    defaultColor: 'Silver',
    modelPath: '/models/hp-elitebook.glb',
    modelScale: 1,
    materials: {
      screen: 'CraftScreen',
    },
  },
  'nothing-phone': {
    id: 'nothing-phone',
    name: 'Nothing Phone 2',
    width: 3.8,
    height: 7.8,
    depth: 0.43,
    cornerRadius: 0.45,
    screenInset: 0.12,
    screenResolution: { width: 1080, height: 2412 },
    screenAspect: 1080 / 2412,
    colors: {
      'Dark Gray': '#2a2a2a',
    },
    defaultColor: 'Dark Gray',
    modelPath: '/models/nothing_phone_2.glb',
    modelScale: 0.01,
    modelRotation: [-Math.PI / 2, -Math.PI / 2, 0],
    materials: {
      screen: 'screen',
      frame: 'sides',
      backPanel: 'back_color',
    },
  },
}

export const DEFAULT_DEVICE_ID = 'iphone-17-pro'

// =============================================================
// Camera Presets
// =============================================================

export interface CameraPreset {
  id: string
  name: string
  category: 'product' | 'editorial'
  position: [number, number, number]
  target: [number, number, number]
}

// Helper: convert rotateH (deg), rotateV (deg), zoom, panX, panY to position/target
function presetFromSliders(
  id: string,
  name: string,
  category: 'product' | 'editorial',
  rotH: number,
  rotV: number,
  zoom: number,
  panX = 0,
  panY = 0
): CameraPreset {
  const h = (rotH * Math.PI) / 180
  const v = (rotV * Math.PI) / 180
  return {
    id,
    name,
    category,
    position: [
      zoom * Math.sin(h) * Math.cos(v) + panX,
      zoom * Math.sin(v) + panY,
      -zoom * Math.cos(h) * Math.cos(v),
    ],
    target: [panX, panY, 0],
  }
}

export const DEVICE_IDS = [
  'iphone-17-pro',
  'ipad-pro-13',
  'macbook-air-15',
  'apple-watch-ultra-2',
  'galaxy-s25-ultra',
  'galaxy-s26-ultra',
  'nothing-phone',
  'iphone-18-pro-max',
  'iphone-duo-open',
  'iphone-duo-half',
  'rugged-phone',
  'macbook-air',
  'dell-latitude-5400',
  'hp-elitebook',
] as const

/** The field of view the angles below, and angle-set shots without their own, were framed at */
export const FRAMING_FOV = 35

/** Moves an angle nearer or farther so the device fills the same share of the frame at any field of view */
export function framePreset({ position, target }: CameraPreset, fov: number) {
  const half = (deg: number) => Math.tan((deg * Math.PI) / 360)
  const k = half(FRAMING_FOV) / half(fov)
  return { position: position.map((p, i) => target[i] + (p - target[i]) * k) as [number, number, number], target }
}

export const CAMERA_PRESETS: CameraPreset[] = [
  presetFromSliders('a', 'A', 'product', 0, 0, 16.5),
  presetFromSliders('b', 'B', 'product', 30, 11, 13),
  presetFromSliders('c', 'C', 'product', -30, 11, 13),
  presetFromSliders('d', 'D', 'product', 0, 0, 6.3, 0, -2.4),
  presetFromSliders('e', 'E', 'product', 0, 0, 6.3, 0, 2.2),
  presetFromSliders('f', 'F', 'editorial', 0, -15, 10, 0, 1.2),
  presetFromSliders('g', 'G', 'editorial', 0, -45, 10, 0, -0.8),
  presetFromSliders('h', 'H', 'editorial', 0, 45, 10, 0, 1),
]

// Lighting environments, in the order the Lighting menu lists them
export const ENV_PRESETS = [
  'studio',
  'city',
  'sunset',
  'night',
  'warehouse',
  'apartment',
  'forest',
  'lobby',
  'park',
] as const

// =============================================================
// Camera Defaults
// =============================================================

// The welcome view, picked on 2026-12-23 from six rendered candidates: the device turned a little
// to its right and seen from just above, through a long lens so its edges stay straight.
const START = { rotateH: -28, rotateV: 8, zoom: 22 }

export const CAMERA = {
  fov: 24,
  ...START,
  position: presetFromSliders('start', 'Start', 'product', START.rotateH, START.rotateV, START.zoom).position,
  minDistance: 3,
  maxDistance: 60,
  minPolarAngle: -Infinity,
  maxPolarAngle: Infinity,
  dampingFactor: 0.05,
  rotateSpeed: 0.5,
  animationDuration: 1200, // ms
} as const

// =============================================================
// Background
// =============================================================

export type BackgroundType = 'transparent' | 'solid' | 'gradient' | 'image'

interface GradientPreset {
  id: string
  name: string
  from: string
  to: string
  angle: number // degrees
}

export const SOLID_COLOR_SWATCHES = [
  '#f2f2f2', '#000000', '#242424', '#1a1a2e', '#0f172a', '#1e293b',
  '#ffffff', '#f8fafc', '#3b82f6', '#8b5cf6',
] as const

export const GRADIENT_PRESETS: GradientPreset[] = [
  { id: 'soft-grey', name: 'Soft Grey', from: '#d8d8d2', to: '#858781', angle: 180 },
  { id: 'slate', name: 'Slate', from: '#1e293b', to: '#334155', angle: 180 },
  { id: 'midnight', name: 'Midnight', from: '#0c1445', to: '#1a0a2e', angle: 160 },
  { id: 'ocean', name: 'Ocean', from: '#0a2342', to: '#1a4a6e', angle: 135 },
  { id: 'forest', name: 'Forest', from: '#0a2a1a', to: '#1a4a2e', angle: 160 },
  { id: 'warm', name: 'Warm', from: '#2d1b00', to: '#1a0f00', angle: 180 },
  { id: 'rose', name: 'Rose', from: '#2a0a1a', to: '#4a1a3a', angle: 135 },
  { id: 'dawn', name: 'Dawn', from: '#ffecd2', to: '#fcb69f', angle: 135 },
  { id: 'cloud', name: 'Cloud', from: '#e0e8f0', to: '#c8d8e8', angle: 180 },
]

// What the preview shows, and exports paint, while no gradient is set
export const PREVIEW_GRADIENT = { from: '#f1f1ed', to: '#a9aaa6', angle: 180 }

// =============================================================
// Built-in Background Images
// =============================================================

interface BackgroundImage {
  id: string
  name: string
  path: string
}

export const BACKGROUND_IMAGES: BackgroundImage[] = [
  { id: 'mesh-cool', name: 'Cool Mesh', path: '/backgrounds/mesh-cool.jpg' },
  { id: 'mesh-warm', name: 'Warm Mesh', path: '/backgrounds/mesh-warm.jpg' },
  { id: 'dark-texture', name: 'Dark Texture', path: '/backgrounds/dark-texture.jpg' },
  { id: 'blur-grey', name: 'Blur Grey', path: '/backgrounds/blur-grey.jpg' },
  { id: 'blur-dark', name: 'Blur Dark', path: '/backgrounds/blur-dark.jpg' },
  { id: 'blur-light', name: 'Blur Light', path: '/backgrounds/blur-light.jpg' },
  { id: 'blur-warm', name: 'Blur Warm', path: '/backgrounds/blur-warm.jpg' },
]

// =============================================================
// Canvas Size Presets
// =============================================================

interface CanvasSizePreset {
  id: string
  name: string
  width: number
  height: number
}

export const CANVAS_SIZES: CanvasSizePreset[] = [
  { id: 'free', name: 'Full', width: 0, height: 0 },
  { id: 'instagram', name: 'Instagram', width: 1080, height: 1080 },
  { id: 'twitter', name: 'Twitter/X', width: 1600, height: 900 },
  { id: 'appstore', name: 'App Store', width: 1290, height: 2796 },
  { id: 'dribbble', name: 'Dribbble', width: 1600, height: 1200 },
  { id: 'linkedin', name: 'LinkedIn', width: 1200, height: 627 },
  { id: 'youtube', name: 'YouTube', width: 1280, height: 720 },
  { id: 'producthunt', name: 'Product Hunt', width: 1270, height: 760 },
]
