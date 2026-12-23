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
  BloomEffect, TiltShiftEffect, Effect, EffectAttribute, KernelSize,
} from 'postprocessing'
import { useAppStore, type AppState } from '../store/appStore'
import { FRAMING_FOV } from '../utils/constants'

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

/**
 * The GPU passes for a look. Half-float keeps highlights above 1 for the tone mapping;
 * Neutral keeps screen colours true where the old Cineon greyed out whites.
 */
export function buildComposer(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, look: AppState, height: number) {
  // Multisampling: the canvas's own antialiasing doesn't reach these off-screen passes,
  // and without it every edge stair-steps
  const composer = new EffectComposer(gl, {
    frameBufferType: THREE.HalfFloatType,
    multisampling: Math.min(8, gl.capabilities.maxSamples),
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
  root.setFrameloop('never')
  const look = useAppStore.getState()
  const { composer, dof } = buildComposer(root.gl, root.scene, camera, look, height)
  root.gl.setPixelRatio(1)
  composer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  const flat = document.createElement('canvas')
  flat.width = width
  flat.height = height
  session = {
    root, width, height, saved, look, composer, dof, flat,
    grainNoise: effectAmount(look, 'grain') > 0 ? grainNoise() : null,
  }
}

/**
 * One frame as base64. With a shot, the camera moves to it and the shot's blur
 * applies; without one, it renders the editor's current view and lens settings.
 */
export function renderFrame(shot: Shot | null, { format = 'png', quality = 0.92 }: Partial<FrameOptions> = {}) {
  if (!session) throw new Error('Call beginFrames first')
  const { root, composer, dof, look, width, height } = session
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

  // The device renders on a clear background and the real one is painted behind it:
  // tone mapping would otherwise shift the background colour
  const background = root.scene.background
  root.scene.background = null
  // The pass clears with whatever colour the last draw left set
  root.gl.setClearColor(0x000000, 0)
  composer.render()
  root.scene.background = background

  const ctx = session.flat.getContext('2d')!
  ctx.clearRect(0, 0, width, height)
  if (look.backgroundType !== 'transparent') {
    if (background instanceof THREE.Color) {
      ctx.fillStyle = `#${background.getHexString()}`
      ctx.fillRect(0, 0, width, height)
    } else if (background instanceof THREE.Texture && background.image) {
      // three stretches a background texture over the whole frame
      ctx.drawImage(background.image as CanvasImageSource, 0, 0, width, height)
    }
  }
  ctx.drawImage(root.gl.domElement, 0, 0, width, height)
  paintFinish(ctx, width, height, effectAmount(look, 'vignette'), effectAmount(look, 'grain'), session.grainNoise)
  const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png'
  return session.flat.toDataURL(mime, quality).split(',')[1]
}

/** Vignette and grain go on the finished frame, so they reach the background too. */
function paintFinish(ctx: CanvasRenderingContext2D, width: number, height: number, vignette: number, grain: number, noise: Float32Array | null) {
  if (vignette > 0) {
    const r = Math.hypot(width, height) / 2
    const shade = ctx.createRadialGradient(width / 2, height / 2, r * 0.55, width / 2, height / 2, r)
    shade.addColorStop(0, 'rgba(0,0,0,0)')
    shade.addColorStop(1, `rgba(0,0,0,${vignetteAlpha(vignette)})`)
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, width, height)
  }
  if (grain > 0 && noise) {
    // Even noise added to every pixel; strength matched to Ultramock's Grain (measured noise at 0.3)
    const img = ctx.getImageData(0, 0, width, height)
    const data = img.data
    const amount = grain * 105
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
}

/** How dark the vignette's corners get; the preview's CSS overlay uses the same value. */
export function vignetteAlpha(vignette: number) {
  return Math.min(0.6, vignette * 0.3)
}

export function endFrames() {
  if (!session) return
  const { root, saved, composer } = session
  const camera = root.camera as THREE.PerspectiveCamera
  camera.position.copy(saved.position)
  camera.quaternion.copy(saved.quaternion)
  camera.up.copy(saved.up)
  camera.fov = saved.fov
  camera.aspect = saved.aspect
  camera.updateProjectionMatrix()
  composer.dispose()
  root.gl.setPixelRatio(saved.pixelRatio)
  root.gl.setSize(root.size.width, root.size.height, false)
  root.setFrameloop(saved.frameloop)
  root.invalidate()
  session = null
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
