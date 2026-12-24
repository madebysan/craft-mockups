/**
 * The one renderer behind the editor preview, the editor's exports and the
 * command line (src/automation.ts): real depth of field, Neutral tone mapping,
 * bloom, tilt shift and sharpen on the GPU, then the background, vignette and
 * grain painted around the device. What the preview shows is what exports.
 */
import * as THREE from 'three'
import type { RootState } from '@react-three/fiber'
import {
  EffectComposer, RenderPass, EffectPass, DepthOfFieldEffect, ToneMappingEffect, ToneMappingMode,
  BloomEffect, TiltShiftEffect, CopyPass, Effect, EffectAttribute, KernelSize,
} from 'postprocessing'
import { useAppStore, type AppState } from '../store/appStore'
import { FRAMING_FOV, PREVIEW_GRADIENT } from '../utils/constants'

// The device model is scaled so its longest side is this long (UniversalDeviceModel)
export const DEVICE_LENGTH = 7.5

/**
 * A camera viewpoint described relative to the device, so one list works for
 * every model: the camera distance follows from the field of view and how much
 * of the frame the device should fill. Lengths are in device lengths (the
 * device's longest side = 1).
 */
export interface Shot {
  name?: string
  size?: number // share of the frame height the device's longest side fills; above 1 crops in
  rotateH?: number // degrees around the device, as in the editor
  rotateV?: number
  roll?: number
  panX?: number // point the camera aims at, from the device's centre
  panY?: number
  fov?: number // degrees
  blur?: number // lens blur strength, 0 = sharp
  focusRange?: number // depth that stays sharp
  focusX?: number // point kept in focus; defaults to the aim point
  focusY?: number
  // Ultramock-style: tilt the device instead of orbiting the camera (degrees). When any
  // is set, rotateH/rotateV/roll are ignored and pan moves across the frame.
  tiltX?: number
  tiltY?: number
  tiltZ?: number
}

export interface FrameOptions {
  width: number
  height: number
  format?: 'png' | 'jpeg' | 'webp'
  quality?: number
}

export const EFFECTS = ['sharpen', 'bloom', 'vignette', 'grain'] as const
export type EffectName = (typeof EFFECTS)[number]

/** An effect's strength, or 0 while it's muted in the Effects list. */
export function effectAmount(look: AppState, name: EffectName) {
  return look.mutedEffects.includes(name) ? 0 : look[name]
}

// Unsharp mask: pushes each pixel away from the average of its four neighbours.
// Ultramock's Sharpen gives its renders their crisp text.
class SharpenEffect extends Effect {
  constructor(amount: number, radius: number) {
    super('SharpenEffect', /* glsl */ `
      uniform float amount;
      uniform float radius;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 d = texelSize * radius;
        vec3 around = texture2D(inputBuffer, uv + vec2(d.x, 0.0)).rgb + texture2D(inputBuffer, uv - vec2(d.x, 0.0)).rgb
          + texture2D(inputBuffer, uv + vec2(0.0, d.y)).rgb + texture2D(inputBuffer, uv - vec2(0.0, d.y)).rgb;
        outputColor = vec4(max(inputColor.rgb + amount * (inputColor.rgb * 4.0 - around), 0.0), inputColor.a);
      }`, {
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map([['amount', new THREE.Uniform(amount)], ['radius', new THREE.Uniform(radius)]]),
    })
  }
}

// The largest buffer worth asking a GPU for; some refuse smaller ones, which renderPasses handles
const MAX_BUFFER_BYTES = 2 ** 31
const BYTES_PER_PIXEL = 8 // half-float RGBA

const fewerSamples = (samples: number) => (samples > 2 ? Math.floor(samples / 2) : 0)

/** The smoothest multisampling whose buffer can fit at this size. */
function samplesFor(maxSamples: number, width: number, height: number) {
  let samples = Math.min(8, maxSamples)
  while (samples > 0 && width * height * BYTES_PER_PIXEL * samples > MAX_BUFFER_BYTES) samples = fewerSamples(samples)
  return samples
}

/**
 * The GPU passes for a look. Half-float keeps highlights above 1 for the tone mapping;
 * Neutral keeps screen colours true where the old Cineon greyed out whites.
 */
export function buildComposer(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, look: AppState, width: number, height: number) {
  // Multisampling: the canvas's own antialiasing doesn't reach these off-screen passes,
  // and without it every edge stair-steps
  const composer = new EffectComposer(gl, {
    frameBufferType: THREE.HalfFloatType,
    multisampling: samplesFor(gl.capabilities.maxSamples, width, height),
  })
  const dof = new DepthOfFieldEffect(camera, { bokehScale: 0, focusRange: 2, resolutionScale: 0.75 })
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(new EffectPass(camera, dof, new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL })))
  const bloom = effectAmount(look, 'bloom')
  if (bloom > 0) {
    // After tone mapping: the screen is boosted to stay white, and bloom before it made the whole screen glow
    composer.addPass(new EffectPass(camera, new BloomEffect({
      intensity: bloom * 0.15, luminanceThreshold: 0.9, luminanceSmoothing: 0.08, mipmapBlur: true, radius: 0.6,
    })))
  }
  if (look.blurMode === 'tiltShift' && look.tiltShift > 0) {
    // A sharp band across the frame (raised or lowered by the position), blurring outside it
    composer.addPass(new EffectPass(camera, new TiltShiftEffect({
      offset: look.tiltShiftPosition,
      rotation: (look.tiltShiftAngle * Math.PI) / 180,
      focusArea: 0.45,
      feather: 0.35,
      kernelSize: look.tiltShift < 0.4 ? KernelSize.SMALL : look.tiltShift < 0.75 ? KernelSize.MEDIUM : KernelSize.LARGE,
      resolutionScale: 0.5,
    })))
  }
  const sharpen = effectAmount(look, 'sharpen')
  if (sharpen > 0) composer.addPass(new EffectPass(camera, new SharpenEffect(sharpen, height / 1080)))
  return { composer, dof }
}

/** True when the browser gave the 3D canvas fewer pixels than asked; it then shows only a corner of the frame. */
function isCanvasClipped({ domElement, getContext }: THREE.WebGLRenderer) {
  const gl = getContext()
  return gl.drawingBufferWidth < domElement.width || gl.drawingBufferHeight < domElement.height
}

/**
 * Browsers cap the 3D canvas (Chrome at 33 million pixels, less than a 2560 x 1440 window at
 * 4x), so a larger frame can't be shown on it whole. The last pass then draws into a buffer of
 * its own instead, and paint() takes it through the canvas in strips that do fit.
 */
function drawInStrips(composer: EffectComposer, width: number, height: number) {
  const renderer = composer.getRenderer()
  const { drawingBufferWidth, drawingBufferHeight } = renderer.getContext()
  // Browser zoom makes the window's size a fraction
  width = Math.floor(width)
  height = Math.floor(height)
  const rows = Math.max(1, Math.floor((drawingBufferWidth * drawingBufferHeight) / width))
  const frame = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace })
  const last = composer.passes[composer.passes.length - 1]
  const render = last.render.bind(last)
  last.renderToScreen = false
  last.render = (gl, input, _output, ...rest) => render(gl, input, frame, ...rest)
  const copy = new CopyPass()
  copy.renderToScreen = true
  return {
    paint(ctx: CanvasRenderingContext2D) {
      for (let y = 0; y < height; y += rows) {
        const strip = Math.min(rows, height - y)
        renderer.setSize(width, strip, false)
        if (isCanvasClipped(renderer)) throw new Error(`The 3D canvas cannot show a ${width} x ${strip} strip`)
        renderer.setViewport(0, y + strip - height, width, height)
        copy.render(renderer, frame, null)
        ctx.drawImage(renderer.domElement, 0, y)
      }
      // The canvas is on screen: leave the whole frame on it, smaller, instead of the last strip
      const scale = Math.sqrt(rows / height)
      renderer.setSize(Math.floor(width * scale), Math.floor(height * scale), false)
      copy.render(renderer, frame, null)
    },
    dispose() {
      frame.dispose()
      copy.dispose()
    },
  }
}

/**
 * Draws the passes and returns whether the frame is really there. A GPU that refuses a
 * buffer drops every draw into it without failing, so `check` looks for that and tries
 * again with less multisampling, each time freeing the buffers that didn't fit.
 */
function renderPasses(composer: EffectComposer, check = true): boolean {
  const renderer = composer.getRenderer()
  const gl = renderer.getContext()
  if (check) while (gl.getError() !== gl.NO_ERROR) { /* forget errors from earlier draws */ }
  for (;;) {
    // Glass is drawn from its own buffer, always with 4 samples: shrink it along with the rest
    renderer.transmissionResolutionScale = composer.multisampling < 4 ? 0.5 : 1
    composer.render()
    if (!check) return true
    let dropped = false
    for (let error = gl.getError(); error !== gl.NO_ERROR; error = gl.getError()) {
      if (error === gl.OUT_OF_MEMORY || error === gl.INVALID_FRAMEBUFFER_OPERATION) dropped = true
    }
    if (gl.isContextLost()) return false
    if (!dropped) return true
    if (composer.multisampling === 0) return false
    composer.multisampling = fewerSamples(composer.multisampling)
  }
}

/** Where a ray first hits the device: what lens blur keeps sharp. */
export function focusHit(scene: THREE.Scene, from: THREE.Vector3, toward: THREE.Vector3) {
  const ray = new THREE.Raycaster(from, toward.clone().sub(from).normalize())
  return ray.intersectObjects(scene.children, true).find((h) => (h.object as THREE.Mesh).isMesh)?.point ?? null
}

/** Aims the lens blur. Blur is set for a 1080-pixel-tall frame and scaled, so previews and 4K look alike. */
export function setLens(dof: DepthOfFieldEffect, blur: number, focusRange: number, target: THREE.Vector3, height: number) {
  dof.bokehScale = (blur * height) / 1080
  dof.target = target
  dof.cocMaterial.focusRange = focusRange * DEVICE_LENGTH
}

/** The editor's own lens settings, focused on the clicked point or wherever the view's centre meets the device. */
export function editorLens(look: AppState, scene: THREE.Scene, camera: THREE.Camera) {
  if (look.blurMode !== 'lens') return { blur: 0, focusRange: look.blurFocusRange, target: new THREE.Vector3() }
  const picked = look.blurFocusMode === 'click' && look.blurFocus ? new THREE.Vector3(...look.blurFocus) : null
  const ahead = camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(100))
  const target = picked ?? focusHit(scene, camera.position, ahead) ?? new THREE.Vector3()
  return { blur: look.blurStrength, focusRange: look.blurFocusRange, target }
}

// Values in -0.5…0.5, a prime length so the pattern doesn't line up with image rows
function grainNoise() {
  const noise = new Float32Array(262139)
  for (let i = 0; i < noise.length; i++) noise[i] = Math.random() - 0.5
  return noise
}

function shotPose(shot: Shot) {
  const fov = shot.fov ?? FRAMING_FOV
  const size = shot.size ?? 0.8
  const distance = DEVICE_LENGTH / (2 * Math.tan(((fov / 2) * Math.PI) / 180) * size)
  const h = ((shot.rotateH ?? 0) * Math.PI) / 180
  const v = ((shot.rotateV ?? 0) * Math.PI) / 180
  const roll = ((shot.roll ?? 0) * Math.PI) / 180
  if (shot.tiltX !== undefined || shot.tiltY !== undefined || shot.tiltZ !== undefined) {
    return tiltedPose(shot, fov, distance)
  }
  const target = new THREE.Vector3((shot.panX ?? 0) * DEVICE_LENGTH, (shot.panY ?? 0) * DEVICE_LENGTH, 0)
  // Same spherical layout as CameraControls: the camera starts on the -Z side
  const position = new THREE.Vector3(
    distance * Math.sin(h) * Math.cos(v) + target.x,
    distance * Math.sin(v) + target.y,
    -distance * Math.cos(h) * Math.cos(v),
  )
  const up = new THREE.Vector3(Math.sin(roll), Math.cos(roll), 0)
  const focus = new THREE.Vector3(
    (shot.focusX ?? shot.panX ?? 0) * DEVICE_LENGTH,
    (shot.focusY ?? shot.panY ?? 0) * DEVICE_LENGTH,
    0,
  )
  return { fov, position, target, up, focus }
}

// Tilting the device by R looks the same as moving the camera by R's inverse around it.
// Signs match Ultramock: negative tiltX tips the top away, positive tiltY turns the
// screen to the camera's right.
function tiltedPose(shot: Shot, fov: number, distance: number) {
  const rad = (deg = 0) => (deg * Math.PI) / 180
  // Turn around Y first, then X: checked against Ultramock's own two-axis shots
  const turn = new THREE.Matrix4().multiplyMatrices(
    new THREE.Matrix4().makeRotationX(rad(shot.tiltX)),
    new THREE.Matrix4().makeRotationY(rad(-(shot.tiltY ?? 0))),
  )
  const back = new THREE.Vector3(0, 0, -1).applyMatrix4(turn)
  const up = new THREE.Vector3(0, 1, 0).applyMatrix4(turn)
  up.applyAxisAngle(back, rad(shot.tiltZ))
  // Points to the frame's left (the camera faces +Z), so a positive pan moves the device right
  const side = new THREE.Vector3().crossVectors(back, up).normalize()
  // Pan slides the view across the frame, in device lengths
  const target = new THREE.Vector3()
    .addScaledVector(side, (shot.panX ?? 0) * DEVICE_LENGTH)
    .addScaledVector(up, (shot.panY ?? 0) * DEVICE_LENGTH)
  const position = target.clone().addScaledVector(back, distance)
  const focus = new THREE.Vector3()
    .addScaledVector(side, (shot.focusX ?? shot.panX ?? 0) * DEVICE_LENGTH)
    .addScaledVector(up, (shot.focusY ?? shot.panY ?? 0) * DEVICE_LENGTH)
  return { fov, position, target, up, focus }
}

let getScene: (() => RootState) | null = null

/** Called from inside the canvas so exports can render the scene. */
export function setSceneGetter(get: () => RootState) {
  getScene = get
}

interface FrameSession {
  root: RootState
  width: number
  height: number
  saved: {
    position: THREE.Vector3
    quaternion: THREE.Quaternion
    up: THREE.Vector3
    fov: number
    aspect: number
    pixelRatio: number
    frameloop: RootState['frameloop']
  }
  look: AppState
  composer: EffectComposer
  dof: DepthOfFieldEffect
  strips: ReturnType<typeof drawInStrips> | null // set when the frame is too large for the 3D canvas
  flat: HTMLCanvasElement
  grainNoise: Float32Array | null
}

let session: FrameSession | null = null

/** Takes over the canvas at the given size until endFrames(); the preview stops drawing meanwhile. */
export function beginFrames(width: number, height: number) {
  if (!getScene) throw new Error('The 3D scene is not ready')
  if (session) endFrames()
  const root = getScene()
  const camera = root.camera as THREE.PerspectiveCamera
  const saved = {
    position: camera.position.clone(),
    quaternion: camera.quaternion.clone(),
    up: camera.up.clone(),
    fov: camera.fov,
    aspect: camera.aspect,
    pixelRatio: root.gl.getPixelRatio(),
    frameloop: root.frameloop,
  }
  const look = useAppStore.getState()
  const { composer, dof } = buildComposer(root.gl, root.scene, camera, look, width, height)
  root.setFrameloop('never')
  root.gl.setPixelRatio(1)
  composer.setSize(width, height, false)
  const strips = isCanvasClipped(root.gl) ? drawInStrips(composer, width, height) : null
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  const flat = document.createElement('canvas')
  flat.width = width
  flat.height = height
  session = {
    root, width, height, saved, look, composer, dof, strips, flat,
    grainNoise: effectAmount(look, 'grain') > 0 ? grainNoise() : null,
  }
}

/**
 * One frame as base64. With a shot, the camera moves to it and the shot's blur
 * applies; without one, it renders the editor's current view and lens settings.
 */
export function renderFrame(shot: Shot | null, { format = 'png', quality = 0.92 }: Partial<FrameOptions> = {}) {
  if (!session) throw new Error('Call beginFrames first')
  const { root, composer, dof, strips, look, width, height } = session
  const camera = root.camera as THREE.PerspectiveCamera
  if (shot) {
    const pose = shotPose(shot)
    camera.fov = pose.fov
    camera.position.copy(pose.position)
    camera.up.copy(pose.up)
    camera.lookAt(pose.target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    // Focus where the line from the camera to the focus point first hits the device, so a
    // screen tilted away from the centre (a laptop's) is what stays sharp
    const target = focusHit(root.scene, camera.position, pose.focus) ?? pose.focus
    setLens(dof, shot.blur ?? 0, shot.focusRange ?? 0.3, target, height)
  } else {
    camera.updateMatrixWorld()
    const lens = editorLens(look, root.scene, camera)
    setLens(dof, lens.blur, lens.focusRange, lens.target, height)
  }

  if (!drawDevice(root, composer)) throw new Error(`The GPU could not draw a ${width} x ${height} frame`)

  const ctx = session.flat.getContext('2d')!
  // A shot has its own camera, so only the editor's view is matched to the preview window
  paintFrame(ctx, root, look, width, height, shot ? { width, height } : root.size, () => {
    if (strips) strips.paint(ctx)
    else ctx.drawImage(root.gl.domElement, 0, 0, width, height)
  })
  if (session.grainNoise) paintGrain(ctx, width, height, effectAmount(look, 'grain'), session.grainNoise)
  const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png'
  const data = session.flat.toDataURL(mime, quality).split(',')[1]
  // The browser returns nothing for a picture too large to encode
  if (!data) throw new Error(`The browser could not save a ${width} x ${height} image`)
  return data
}

/**
 * The device renders on a clear background and the real one is painted behind it:
 * tone mapping would otherwise shift the background colour.
 */
export function drawDevice(root: RootState, composer: EffectComposer, check?: boolean) {
  const background = root.scene.background
  root.scene.background = null
  // The pass clears with whatever colour the last draw left set
  root.gl.setClearColor(0x000000, 0)
  try {
    return renderPasses(composer, check)
  } finally {
    root.scene.background = background
  }
}

/** The background, the device and the vignette over both. */
function paintFrame(ctx: CanvasRenderingContext2D, root: RootState, look: AppState, width: number, height: number, view: { width: number; height: number }, paintDevice: () => void) {
  ctx.clearRect(0, 0, width, height)
  if (look.backgroundType !== 'transparent') paintBackground(ctx, root.scene.background, look, width, height, view)
  paintDevice()
  paintVignette(ctx, width, height, effectAmount(look, 'vignette'))
}

/**
 * The background as the viewport's CSS shows it. There it covers the whole window, and a fixed
 * export size is a centred, full-height part of that window, so it gets that part of the background.
 */
function paintBackground(ctx: CanvasRenderingContext2D, background: THREE.Scene['background'], look: AppState, width: number, height: number, view: { width: number; height: number }) {
  const w = (view.width * height) / view.height // the window's width at this scale
  const picture = background instanceof THREE.Texture ? (background.image as HTMLImageElement) : null
  if (look.showSurface && background instanceof THREE.Color) {
    ctx.fillStyle = `#${background.getHexString()}`
  } else if (look.backgroundType === 'gradient') {
    const { from, to, angle } = { ...PREVIEW_GRADIENT, ...look.backgroundGradient }
    // CSS angles: 0° points up, 90° right; the line is long enough to reach the corners
    const rad = (angle * Math.PI) / 180
    const dx = Math.sin(rad)
    const dy = -Math.cos(rad)
    const half = (Math.abs(dx) * w + Math.abs(dy) * height) / 2
    const line = ctx.createLinearGradient(width / 2 - dx * half, height / 2 - dy * half, width / 2 + dx * half, height / 2 + dy * half)
    line.addColorStop(0, from)
    line.addColorStop(1, to)
    ctx.fillStyle = line
  } else if (look.backgroundType === 'image' && picture?.naturalWidth) {
    // As CSS `cover`: fill the window (and a frame wider than it), keep the proportions, crop what sticks out
    const scale = Math.max(w / picture.naturalWidth, width / picture.naturalWidth, height / picture.naturalHeight)
    const pw = picture.naturalWidth * scale
    const ph = picture.naturalHeight * scale
    ctx.drawImage(picture, (width - pw) / 2, (height - ph) / 2, pw, ph)
    return
  } else {
    // Also stands in for an image that is missing or still loading
    ctx.fillStyle = look.backgroundColor
  }
  ctx.fillRect(0, 0, width, height)
}

/** Vignette and grain go on the finished frame, so they reach the background too. */
function paintVignette(ctx: CanvasRenderingContext2D, width: number, height: number, vignette: number) {
  if (vignette > 0) {
    const r = Math.hypot(width, height) / 2
    const shade = ctx.createRadialGradient(width / 2, height / 2, r * 0.55, width / 2, height / 2, r)
    shade.addColorStop(0, 'rgba(0,0,0,0)')
    shade.addColorStop(1, `rgba(0,0,0,${vignetteAlpha(vignette)})`)
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, width, height)
  }
}

// Even noise added to every pixel; strength matched to Ultramock's Grain (measured noise at 0.3)
const GRAIN_STRENGTH = 105

function paintGrain(ctx: CanvasRenderingContext2D, width: number, height: number, grain: number, noise: Float32Array) {
  const img = ctx.getImageData(0, 0, width, height)
  const data = img.data
  const amount = grain * GRAIN_STRENGTH
  // A new start each frame keeps grain alive in video
  let n = Math.floor(Math.random() * noise.length)
  for (let i = 0; i < data.length; i += 4) {
    const v = noise[n] * amount
    n = n + 1 === noise.length ? 0 : n + 1
    data[i] += v
    data[i + 1] += v
    data[i + 2] += v
  }
  ctx.putImageData(img, 0, 0)
}

/** How dark the vignette's corners get; the preview's CSS overlay uses the same value. */
export function vignetteAlpha(vignette: number) {
  return Math.min(0.6, vignette * 0.3)
}

export function endFrames() {
  if (!session) return
  const { root, saved, composer, strips } = session
  const camera = root.camera as THREE.PerspectiveCamera
  camera.position.copy(saved.position)
  camera.quaternion.copy(saved.quaternion)
  camera.up.copy(saved.up)
  camera.fov = saved.fov
  camera.aspect = saved.aspect
  camera.updateProjectionMatrix()
  composer.dispose()
  strips?.dispose()
  root.gl.setPixelRatio(saved.pixelRatio)
  root.gl.setSize(root.size.width, root.size.height, false)
  root.setFrameloop(saved.frameloop)
  root.invalidate()
  session = null
}

const GRAIN_TILE = 512
// Noise that changes on every frame is more than the video encoder can keep: it smooths the
// grain away. Ten changes a second stay alive and keep the strength of a still.
const GRAIN_HOLD_MS = 100

/** The same noise as paintGrain, as two tiles the GPU can add and subtract while a recording runs. */
function grainTiles(ctx: CanvasRenderingContext2D, noise: Float32Array) {
  return [1, -1].map((sign) => {
    const tile = document.createElement('canvas')
    tile.width = tile.height = GRAIN_TILE
    const tileCtx = tile.getContext('2d')!
    const img = tileCtx.createImageData(GRAIN_TILE, GRAIN_TILE)
    for (let i = 0; i < img.data.length; i += 4) {
      // Full strength (0.5) fills the 0…255 range; globalAlpha scales it down
      img.data.fill(Math.max(0, noise[(i / 4) % noise.length] * sign) * 510, i, i + 3)
      img.data[i + 3] = 255
    }
    tileCtx.putImageData(img, 0, 0)
    return ctx.createPattern(tile, 'repeat')!
  })
}

function paintGrainTiles(ctx: CanvasRenderingContext2D, width: number, height: number, grain: number, [lighter, darker]: CanvasPattern[], shift: DOMMatrix, clear: CanvasRenderingContext2D | null) {
  const add = (pattern: CanvasPattern) => {
    pattern.setTransform(shift)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = Math.min(1, (grain * GRAIN_STRENGTH) / 510)
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, width, height)
  }
  // Against white, 'difference' turns the picture into its negative
  const invert = () => {
    ctx.globalCompositeOperation = 'difference'
    ctx.globalAlpha = 1
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, height)
  }
  ctx.save()
  // The tiles fill clear areas too. A copy of the frame cuts them out again; laying it over
  // itself first makes soft edges solid, so cutting doesn't fade them twice.
  if (clear) {
    clear.canvas.width = width
    clear.canvas.height = height
    clear.drawImage(ctx.canvas, 0, 0)
    for (let i = 0; i < 3; i++) ctx.drawImage(clear.canvas, 0, 0)
  }
  add(lighter)
  // The canvas can only add light, so the darker half is added to the negative
  invert()
  add(darker)
  invert()
  if (clear) {
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(clear.canvas, 0, 0)
  }
  ctx.restore()
}

let recording: {
  ctx: CanvasRenderingContext2D
  copy: CanvasRenderingContext2D
  tiles: CanvasPattern[]
  shift: DOMMatrix
  shiftedAt: number
  frameMs: number
  nextAt: number
  held: boolean
} | null = null

/** Starts a canvas that shows every drawn frame as an export would: background, vignette and grain included. */
export function startRecordingCanvas(fps: number) {
  const newCanvas = () => document.createElement('canvas').getContext('2d')!
  const ctx = newCanvas()
  recording = { ctx, copy: newCanvas(), tiles: grainTiles(ctx, grainNoise()), shift: new DOMMatrix(), shiftedAt: 0, frameMs: 1000 / fps, nextAt: 0, held: false }
  // Left empty until the next frame is drawn: what the 3D canvas holds now is from before a clip rewound
  const { width, height } = getScene!().gl.domElement
  ctx.canvas.width = width
  ctx.canvas.height = height
  return ctx.canvas
}

/** While held, drawn frames are left out of the recording. */
export function holdRecording(held: boolean) {
  if (recording) recording.held = held
}

export function stopRecordingCanvas() {
  recording = null
}

/** Copies the frame just drawn on the 3D canvas to the recording, if one is running. */
export function paintRecording() {
  if (!recording || recording.held || !getScene) return
  const { ctx, copy, tiles, frameMs, nextAt } = recording
  // Keep to the chosen frame rate on faster screens; a quarter frame of slack absorbs uneven timing
  const now = performance.now()
  if (now < nextAt - frameMs / 4) return
  recording.nextAt = now > nextAt + frameMs ? now + frameMs : nextAt + frameMs
  const root = getScene()
  const look = useAppStore.getState()
  const { width, height } = root.gl.domElement
  if (ctx.canvas.width !== width || ctx.canvas.height !== height) {
    ctx.canvas.width = width
    ctx.canvas.height = height
  }
  paintFrame(ctx, root, look, width, height, root.size, () => ctx.drawImage(root.gl.domElement, 0, 0))
  const grain = effectAmount(look, 'grain')
  if (grain <= 0) return
  if (now - recording.shiftedAt >= GRAIN_HOLD_MS) {
    const step = () => Math.floor(Math.random() * GRAIN_TILE)
    recording.shift = new DOMMatrix().translateSelf(step(), step())
    recording.shiftedAt = now
  }
  paintGrainTiles(ctx, width, height, grain, tiles, recording.shift, look.backgroundType === 'transparent' ? copy : null)
}

/** One still of a shot, as base64. */
export function renderShot(shot: Shot, options: FrameOptions) {
  beginFrames(options.width, options.height)
  try {
    return renderFrame(shot, options)
  } finally {
    endFrames()
  }
}

/** The editor's current view at an export size, as a Blob. */
export async function renderView(options: FrameOptions): Promise<Blob> {
  beginFrames(options.width, options.height)
  try {
    const data = renderFrame(null, options)
    return await (await fetch(`data:image/${options.format ?? 'png'};base64,${data}`)).blob()
  } finally {
    endFrames()
  }
}
