// Ultramock → Craft: turn an Ultramock project (as returned by the ultramock-api
// MCP's get_project) into a Craft angle set with the same shots, look and video
// timeline, so the two can be rendered from the same screenshot and compared.
// Only reads a saved project file; it never talks to Ultramock.

// Ultramock's phone models → the closest Craft device
const DEVICES = [
  [/^iphone/i, 'iphone-17-pro'],
  [/^galaxyS26/i, 'galaxy-s26-ultra'],
  [/^(pixel|galaxy)/i, 'galaxy-s25-ultra'],
  [/^ipad/i, 'ipad-pro-13'],
  [/^macbook/i, 'macbook-air-15'],
  [/^watch/i, 'apple-watch-ultra-2'],
]

// Calibrated on 2026-10-28 against Ultramock's "App Store iPhone Images" shots of
// a Pixel 10 Pro: at zoom 3.05 and fov 24 a phone fills 85% of the frame height.
const SIZE_K = 0.97 * 0.85 * 3.05 * Math.tan((12 * Math.PI) / 180) // 0.97: video frames ran 3% large
// Ultramock's zoom and pan are world units, and its phone is 2 × SIZE_K long in them
// (measured from the flat start of a scene panned 0.355); Craft pans in device lengths.
const ULTRAMOCK_LENGTH = 2 * SIZE_K
// Lens blur, matched by eye against Ultramock video frames: Craft blur = strength ×
// 0.4 (set for a 1080-pixel frame), and the focus range is in the same world units
// as pan. Single-setting still tests suggested more blur for far cameras, but scaling
// by distance smeared far video shots.
const BLUR_K = 0.4

const LENS = 4 // Ultramock blurMode for lens blur; 1 radial, 2 directional, 3 tilt shift
// Mode 2 renders as a sharp upper band with blur below it: Craft's tilt shift, band raised
const BAND = 2

// Finishing effects, matched against single-setting exports on 2026-10-28
function effectsFrom(state) {
  return {
    sharpen: round((state.sharpen ?? 0) * 3), // Ultramock 0.34 ≈ Craft 1
    vignette: round(state.vignette ?? 0),
    grain: round(state.grain ?? 0),
    bloom: state.bloomEnabled ? round(state.bloomStrength ?? 1) : 0,
    blurMode: state.blurMode === BAND ? 'tiltShift' : 'none',
    tiltShift: state.blurMode === BAND ? round(Math.min(1, (state.blurStrength ?? 13) / 20)) : 0,
    tiltShiftPosition: state.blurMode === BAND ? 0.25 : 0,
    tiltShiftAngle: state.blurMode === BAND ? round(state.blurAngle ?? 0) : 0,
  }
}

/** Accepts the project JSON, or the MCP tool result wrapper ([{ type: 'text', text }]). */
export function parseProject(raw) {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (Array.isArray(data) && data[0]?.type === 'text') return JSON.parse(data[0].text)
  return data
}

function shotFrom(name, state) {
  const fov = state.fov ?? 24
  const size = SIZE_K / ((state.zoom ?? 3) * Math.tan(((fov / 2) * Math.PI) / 180))
  // Ultramock tilts the device rather than orbiting the camera; Craft's tilt fields do the same
  const shot = {
    name,
    size: round(size),
    tiltX: round(state.tiltX ?? 0),
    tiltY: round(state.tiltY ?? 0),
    tiltZ: round(state.tiltZ ?? 0),
    panX: round((state.panX ?? 0) / ULTRAMOCK_LENGTH),
    panY: round(-(state.panY ?? 0) / ULTRAMOCK_LENGTH),
    fov: round(fov),
  }
  if (state.blurMode === LENS && (state.lensStrength ?? 0) > 0) {
    shot.blur = round(state.lensStrength * BLUR_K)
    shot.focusRange = round((state.lensFocusRange ?? 0.8) / ULTRAMOCK_LENGTH)
  }
  return shot
}

const round = (v) => Math.round(v * 1000) / 1000

// Settings Craft can't reproduce yet, so a comparison knows what to discount
function unsupported(state) {
  const found = []
  if (state.blurMode === 1) found.push('radial blur')
  if (state.blurMode === 3) found.push('blur mode 3 (no visible effect in tests)')
  if (state.blurMode === LENS && state.lensAutoFocus === false) found.push('manual lens focus distance')
  if (state.fisheye > 0) found.push('fish eye')
  if (state.ghostEnabled) found.push('ghost')
  if (state.screenGlass) found.push('screen glass')
  if (state.contactShadow) found.push('contact shadow')
  if (state.caStrength > 0) found.push('chromatic aberration')
  if (state.lightRig && state.lightRig !== 'device-light-studio') found.push(`light rig ${state.lightRig}`)
  if (state.environment) found.push(`scene ${state.environment}`)
  for (const key of ['postExposure', 'postBrightness', 'postShadows', 'postMidtones', 'postHighlights']) {
    if (state[key]) found.push(key.replace('post', 'post ').toLowerCase())
  }
  if (state.postSaturation !== undefined && state.postSaturation !== 1) found.push('post saturation')
  return found
}

// Shots are looked up by name, ignoring case, so a repeated name gets a number
function uniqueNames() {
  const used = new Set()
  return (name) => {
    let unique = name
    for (let i = 2; used.has(unique.toLowerCase()); i++) unique = `${name} ${i}`
    used.add(unique.toLowerCase())
    return unique
  }
}

/** Builds a Craft angle set: one shot per scene, plus one per keyframe for the timeline. */
export function toCraftSet(project) {
  const scenes = project.payload?.timeline?.scenes ?? []
  if (!scenes.length) throw new Error('The project has no scenes (shots)')
  const first = scenes[0].baseState ?? {}
  const model = first.mockupModel ?? project.dialValues?.['Viewport.devices.mockupModel'] ?? ''
  const deviceId = DEVICES.find(([pattern]) => pattern.test(model))?.[1] ?? 'iphone-17-pro'
  const background = scenes[0].presentation?.background
  const setup = {
    deviceId,
    backgroundType: 'solid',
    backgroundColor: background?.colorLight ?? project.dialValues?.['Viewport.scene.bgColor'] ?? '#f2f2f2',
    envPreset: 'studio',
    envIntensity: 1,
    showReflection: (first.reflectionStrength ?? 0) > 0,
    screenGlow: first.screenPower ?? 1,
    // Ultramock's phones read as satin to matte; a Pixel's porcelain frame is matte
    frameFinish: /^pixel/i.test(model) ? 'matte' : 'satin',
    // Effects are one per Craft render, so the first shot's apply to the whole set
    ...effectsFrom(first),
  }

  const shots = []
  const timeline = []
  const notes = new Set()
  const uniqueName = uniqueNames()
  // Scenes claim their names before keyframes do, so "Shot key 1" can also be a scene
  const sceneNames = scenes.map((scene) => scene.name && uniqueName(scene.name))
  for (const [index, scene] of scenes.entries()) {
    const name = sceneNames[index] || uniqueName(`shot ${shots.length + 1}`)
    shots.push(shotFrom(name, scene.baseState ?? {}))
    unsupported(scene.baseState ?? {}).forEach((n) => notes.add(n))
    const keys = (scene.keyframes ?? []).map((kf, i) => {
      const shotName = uniqueName(`${name} key ${i + 1}`)
      shots.push(shotFrom(shotName, { ...scene.baseState, ...kf.state }))
      unsupported({ ...scene.baseState, ...kf.state }).forEach((n) => notes.add(n))
      return { t: kf.t, shot: shotName, out: kf.outEasing ?? [0, 0], in: kf.inEasing ?? [1, 1] }
    })
    timeline.push({ scene: name, duration: scene.duration, keys: keys.length ? keys : [{ t: 0, shot: name }] })
  }
  if (model && !/^(iphone|ipad|watch)/i.test(model)) notes.add(`device ${model} shown as ${deviceId}`)

  return {
    description: `Converted from the Ultramock project "${project.name}" (${project.id}) for a side-by-side comparison.`,
    setup,
    shots,
    video: timeline.map((s) => s.scene),
    timeline,
    unsupported: [...notes],
  }
}

// cubic-bezier(x1, y1, x2, y2) at progress x, like CSS
function bezier([x1, y1], [x2, y2], x) {
  const at = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3
  let lo = 0
  let hi = 1
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (at(x1, x2, mid) < x) lo = mid
    else hi = mid
  }
  return at(y1, y2, (lo + hi) / 2)
}

/** The camera at `seconds` into a timeline: keyframes eased within a scene, hard cuts between scenes. */
export function timelineShot(timeline, shotsByName, seconds, fullShot) {
  let start = 0
  let scene = timeline[timeline.length - 1]
  for (const s of timeline) {
    if (seconds < start + s.duration) {
      scene = s
      break
    }
    start += s.duration
  }
  const t = Math.min(1, Math.max(0, (seconds - start) / scene.duration))
  const keys = scene.keys
  const get = (k) => fullShot(shotsByName.get(k.shot.toLowerCase()))
  if (keys.length === 1 || t <= keys[0].t) return get(keys[0])
  const next = keys.findIndex((k) => k.t >= t)
  if (next === -1) return get(keys[keys.length - 1])
  const a = keys[next - 1]
  const b = keys[next]
  const u = bezier(a.out ?? [0, 0], b.in ?? [1, 1], (t - a.t) / (b.t - a.t || 1))
  const from = get(a)
  const to = get(b)
  const shot = {}
  for (const key of Object.keys(from)) {
    shot[key] = typeof from[key] === 'number' ? from[key] + (to[key] - from[key]) * u : from[key]
  }
  return shot
}

export function timelineSeconds(timeline) {
  return timeline.reduce((sum, s) => sum + s.duration, 0)
}
