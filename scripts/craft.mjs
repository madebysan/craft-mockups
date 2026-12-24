#!/usr/bin/env node
// Craft from the command line: apply a setup, load screenshots or a video, and
// export files without touching the editor. Runs the real app in a hidden
// Chromium window (the 3D scene needs a browser) and drives it through the
// window.craft commands in src/automation.ts.
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { spawn, spawnSync } from 'node:child_process'
import { chromium } from 'playwright'
import { parseProject, toCraftSet, timelineShot, timelineSeconds } from './ultramock.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SHOT_SETS = path.join(ROOT, 'scripts', 'shots')
const DEFAULT_DEVICE = 'iphone-17-pro'
// Which built-in angle set suits each device; anything else is a phone
const DEVICE_SHOT_SETS = {
  'ipad-pro-13': 'tablet',
  'macbook-air-15': 'laptop',
  'macbook-pro-16': 'laptop',
  'apple-watch-ultra-2': 'watch',
  'macbook-air': 'laptop',
  'dell-latitude-5400': 'laptop',
  'hp-elitebook': 'laptop',
  'iphone-duo-open': 'tablet',
  'iphone-duo-half': 'tablet',
}

const HELP = `Usage: npm run craft -- <command> [options]

Commands
  catalog              Print devices, colours, camera angles, sizes, lighting and every setup key.
  setup                Print the full setup that results from the defaults, --setup and --set.
                       Add --out look.json to save it.
  render               Render mockups to files: through the editor's own export (default), or a
                       set of camera angles with --shots.
  video                Render a video where the camera glides through angles of a set (MP4).
  capture <url>        Screenshot a web page at a device's exact screen size (--device).
  from-ultramock <project.json>
                       Turn an Ultramock project (saved get_project output from the ultramock-api
                       MCP) into a Craft angle set with the same shots, look and video timeline.
                       --out writes it; render it with --shots <that file>.
  compare              Side-by-side sheets of Ultramock and Craft renders: --ultramock <folder>
                       --craft <folder> --out <folder>. Pairs stills by the name after the last
                       " - ", and the first video in each folder.

Options
  --setup <file.json>  Setup file: one from "setup", or settings copied in the editor (Looks > Copy).
                       Repeat to render every input with each setup.
  --set key=value      Override one setup value; repeatable. Values are read as JSON when they
                       parse (true, 12, null, {"from":"#000000","to":"#ffffff","angle":180}), else as text.
  --input <file>       Screenshot or screen recording; repeatable. Each image renders its own file.
                       A video must be the only input and exports as WebM.
  --background <file>  Image file to use as the background.
  --out <path>         render: output folder (default ./craft-out). setup: file to write.
  --name <name>        Base name for output files (default: the input's file name).
  --angles             Export a ZIP of every camera angle per input instead of one image.
  --device <id>        Shortcut for --set deviceId=<id>; also picks capture's screen size.
  --shots <set>        render/video: an angle set from scripts/shots (phone, tablet, laptop,
                       watch), a path to one, or "auto" to pick by device. Writes one still per
                       angle, named "<name> - <angle>", plus contact-sheet.jpg.
  --only <a,b,...>     render --shots: only these angles.
  --through <a,b,...>  video: the angles to glide through, in order (default: the set's "video").
                       A set with a "timeline" (from from-ultramock) replays it instead, with cuts.
  --seconds <n>        video: length, default 12.
  --fps <n>            video: frame rate, default 60.
  --size <WxH>         render --shots and video: output size, default 3840x2160.
  --format <fmt>       render --shots: png (default), jpeg or webp.
  --url <url>          Use a running Craft (e.g. http://localhost:5173) instead of starting one.
  --viewport <WxH>     Browser size, default 1440x900. With canvasSize "free" the export is this
                       size times exportMultiplier.
  --headed             Show the browser window.
  --wait <ms>          capture: settle time after the page loads, default 2500.
  --timeout <ms>       Per-step timeout, default 120000.

Output
  Progress goes to stderr; a JSON result goes to stdout.
`

const CAMERA_KEYS = ['cameraPreset', 'cameraZoom', 'cameraRotateH', 'cameraRotateV', 'cameraPanX', 'cameraPanY', 'cameraRoll', 'cameraFov']

const MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.avif': 'image/avif',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm',
}

function log(...args) {
  console.error('[craft]', ...args)
}

function fail(message) {
  console.error(`craft: ${message}`)
  process.exit(1)
}

function parseValue(raw) {
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

async function readJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'))
  } catch (error) {
    fail(`Could not read setup ${file}: ${error.message}`)
  }
}

async function readMedia(file) {
  const type = MIME[path.extname(file).toLowerCase()]
  if (!type) fail(`Unsupported file type: ${file}`)
  const data = await fs.readFile(file).catch(() => fail(`Could not read ${file}`))
  return { name: path.basename(file), type, base64: data.toString('base64') }
}

async function uniquePath(file) {
  const { dir, name, ext } = path.parse(file)
  for (let i = 1; ; i++) {
    const candidate = i === 1 ? file : path.join(dir, `${name}-${i}${ext}`)
    try {
      await fs.access(candidate)
    } catch {
      return candidate
    }
  }
}

async function startServer() {
  const { createServer } = await import('vite')
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5199, strictPort: false } })
  await server.listen()
  const url = server.resolvedUrls?.local[0]
  if (!url) fail('Vite started without a local URL')
  return { url, close: () => server.close() }
}

async function openCraft({ url, viewport, headed, timeout }) {
  const browser = await chromium.launch({
    headless: !headed,
    args: ['--autoplay-policy=no-user-gesture-required', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'],
  })
  const context = await browser.newContext({ viewport, acceptDownloads: true })
  // Skip the welcome dialog
  await context.addInitScript(() => localStorage.setItem('craft-welcomed', '1'))
  const page = await context.newPage()
  page.setDefaultTimeout(timeout)
  page.on('pageerror', (error) => log('page error:', error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') log('console error:', message.text())
  })

  const target = new URL(url)
  target.searchParams.set('automation', '1')
  await page.goto(target.href, { waitUntil: 'load' })
  await page.waitForFunction(() => window.craft?.version === 1, null, { timeout: 30_000 }).catch(() => {
    fail(`${url} has no automation commands. Point --url at a build that includes src/automation.ts.`)
  })
  const renderer = await page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown'
  })
  log(`renderer: ${renderer}`)
  if (/swiftshader|llvmpipe|software/i.test(renderer)) log('Rendering in software; large exports will be slow. Try --headed.')
  return { browser, page }
}

async function resolveSetups(values, page) {
  const overrides = {}
  for (const pair of values.set ?? []) {
    const at = pair.indexOf('=')
    if (at < 1) fail(`--set needs key=value, got "${pair}"`)
    overrides[pair.slice(0, at)] = parseValue(pair.slice(at + 1))
  }
  const files = values.setup ?? []
  const setups = files.length
    ? await Promise.all(files.map(async (file) => ({ label: path.parse(file).name, setup: await readJson(file) })))
    : [{ label: null, setup: {} }]
  for (const entry of setups) {
    entry.setup = { ...entry.setup, ...overrides }
    const errors = await page.evaluate((s) => window.craft.validateSetup(s), entry.setup)
    if (errors.length) fail(`Setup ${entry.label ?? '(--set)'} is invalid:\n- ${errors.join('\n- ')}`)
  }
  return setups
}

function parseSize(value, flag) {
  const match = /^(\d+)x(\d+)$/.exec(value)
  if (!match) fail(`${flag} must look like 3840x2160`)
  return { width: Number(match[1]), height: Number(match[2]) }
}

async function loadShotSet(name, deviceId) {
  const set = name === 'auto' ? (DEVICE_SHOT_SETS[deviceId] ?? 'phone') : name
  const file = set.endsWith('.json') ? path.resolve(set) : path.join(SHOT_SETS, `${set}.json`)
  const data = await readJson(file)
  if (!Array.isArray(data.shots) || !data.shots.length) fail(`${file} has no shots`)
  return { name: path.parse(file).name, setup: {}, ...data }
}

// Loads the inputs and the look (angle set's setup, then --setup/--set/--device) for shot renders
async function prepareShots(values, page, timeout) {
  const inputs = values.input ?? []
  if (!inputs.length) fail('needs at least one --input')
  const media = await Promise.all(inputs.map(readMedia))
  if (media.some((m) => m.type.startsWith('video/'))) fail('--shots and video work from screenshots, not screen recordings')

  const [{ setup: userSetup }] = await resolveSetups({ ...values, setup: values.setup?.slice(0, 1) }, page)
  const set = await loadShotSet(values.shots ?? 'auto', userSetup.deviceId ?? DEFAULT_DEVICE)
  const look = Object.fromEntries(
    Object.entries({ ...set.setup, ...userSetup }).filter(([key]) => !CAMERA_KEYS.includes(key)),
  )
  const errors = await page.evaluate((s) => window.craft.validateSetup(s), look)
  if (errors.length) fail(`Setup is invalid:\n- ${errors.join('\n- ')}`)

  await page.evaluate(async ([s, ms]) => {
    window.craft.resetSetup()
    await window.craft.waitUntilReady(ms)
    window.craft.applySetup(s)
  }, [look, timeout])
  if (values.background) await page.evaluate((file) => window.craft.setBackgroundImage(file), await readMedia(values.background))
  const loaded = await page.evaluate((files) => window.craft.loadMedia(files), media)
  return { set, names: loaded.screenshots, look }
}

async function contactSheet(files, outDir) {
  if (files.length < 2) return null
  const sheet = await uniquePath(path.join(outDir, 'contact-sheet.jpg'))
  const font = '/System/Library/Fonts/Helvetica.ttc'
  const result = spawnSync('magick', [
    'montage', '-label', '%t', ...files, '-tile', '5x', '-geometry', '480x270+8+8', '-background', '#1c1c1c',
    '-fill', '#dddddd', '-pointsize', '14', ...(existsSync(font) ? ['-font', font] : []), sheet,
  ])
  if (result.error || !existsSync(sheet)) {
    log('skipped the contact sheet (needs ImageMagick: brew install imagemagick)')
    return null
  }
  return sheet
}

async function renderShots(values, page, timeout) {
  const { set, names } = await prepareShots(values, page, timeout)
  const { width, height } = parseSize(values.size ?? '3840x2160', '--size')
  const format = values.format ?? 'png'
  if (!['png', 'jpeg', 'webp'].includes(format)) fail('--format must be png, jpeg or webp')
  const only = values.only?.split(',').map((n) => n.trim().toLowerCase())
  const shots = only ? set.shots.filter((shot) => only.includes(shot.name.toLowerCase())) : set.shots
  if (only && shots.length !== only.length) {
    fail(`Unknown angle in --only. ${set.name} has: ${set.shots.map((shot) => shot.name).join(', ')}`)
  }
  const outDir = path.resolve(values.out ?? 'craft-out')
  await fs.mkdir(outDir, { recursive: true })
  const ext = format === 'jpeg' ? 'jpg' : format

  const files = []
  for (let i = 0; i < names.length; i++) {
    await page.evaluate(async ([index, ms]) => {
      window.craft.selectScreenshot(index)
      await window.craft.waitUntilReady(ms)
    }, [i, timeout])
    const base = values.name ? (names.length === 1 ? values.name : `${values.name} ${names[i]}`) : names[i]
    for (const shot of shots) {
      const data = await page.evaluate(
        ([s, options]) => window.craft.renderShot(s, options),
        [shot, { width, height, format }],
      )
      const file = await uniquePath(path.join(outDir, `${base} - ${shot.name}.${ext}`))
      await fs.writeFile(file, Buffer.from(data, 'base64'))
      log(`wrote ${path.basename(file)}`)
      files.push(file)
    }
  }
  return { set: set.name, files, contactSheet: await contactSheet(files, outDir) }
}

// Camera values a glide interpolates, with the defaults the renderer uses
const SHOT_DEFAULTS = { size: 0.8, rotateH: 0, rotateV: 0, roll: 0, panX: 0, panY: 0, fov: 35, blur: 0, focusRange: 0.3 }

function fullShot(shot) {
  const tilted = shot.tiltX !== undefined || shot.tiltY !== undefined || shot.tiltZ !== undefined
  const full = { ...SHOT_DEFAULTS, ...(tilted ? { tiltX: 0, tiltY: 0, tiltZ: 0 } : {}), ...shot }
  full.focusX = shot.focusX ?? full.panX
  full.focusY = shot.focusY ?? full.panY
  return full
}

// Smooth path through the shots (Catmull-Rom) at a steady pace, speeding up over the
// first `ramp` of the video and settling over the last. Easing the whole path instead
// left the last few seconds nearly still.
function glide(shots, u, ramp) {
  const top = 1 / (1 - ramp)
  const eased = u < ramp
    ? (top * u * u) / (2 * ramp)
    : u > 1 - ramp
      ? 1 - (top * (1 - u) ** 2) / (2 * ramp)
      : top * (u - ramp / 2)
  const t = eased * (shots.length - 1)
  const i = Math.min(Math.floor(t), shots.length - 2)
  const f = t - i
  const at = (k) => shots[Math.max(0, Math.min(shots.length - 1, k))]
  const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
  const frame = { ...p1 }
  for (const key of Object.keys(p1)) {
    if (typeof p1[key] !== 'number') continue
    const [a, b, c, d] = [p0[key], p1[key], p2[key], p3[key]]
    frame[key] = 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f)
  }
  frame.blur = Math.max(0, frame.blur)
  frame.size = Math.max(0.05, frame.size)
  frame.focusRange = Math.max(0.01, frame.focusRange)
  return frame
}

async function renderVideo(values, page, timeout) {
  if ((values.input ?? []).length > 1) fail('video takes one --input')
  const { set, names } = await prepareShots(values, page, timeout)
  const { width, height } = parseSize(values.size ?? '3840x2160', '--size')
  if (width % 2 || height % 2) fail('--size needs even numbers for MP4')
  const fps = Number(values.fps ?? 60)
  const byName = new Map(set.shots.map((shot) => [shot.name.toLowerCase(), shot]))
  const useTimeline = Array.isArray(set.timeline) && !values.through
  const seconds = useTimeline ? timelineSeconds(set.timeline) : Number(values.seconds ?? 12)
  const path_ = useTimeline
    ? set.timeline.map((scene) => scene.scene)
    : values.through?.split(',').map((n) => n.trim()) ?? set.video ?? set.shots.map((shot) => shot.name)
  const shots = useTimeline
    ? []
    : path_.map((name) => byName.get(name.toLowerCase()) ?? fail(`${set.name} has no angle "${name}"`)).map(fullShot)
  if (!useTimeline && shots.length < 2) fail('a glide needs at least two angles')
  if (useTimeline) {
    for (const scene of set.timeline) {
      for (const key of scene.keys) if (!byName.has(key.shot.toLowerCase())) fail(`timeline names a missing angle "${key.shot}"`)
    }
  }

  const outDir = path.resolve(values.out ?? 'craft-out')
  await fs.mkdir(outDir, { recursive: true })
  const file = await uniquePath(path.join(outDir, `${values.name ?? names[0]} - ${set.name} ${useTimeline ? 'video' : 'glide'}.mp4`))
  const frames = Math.round(seconds * fps)
  const ramp = Math.min(0.25, 1 / seconds) // about a second each end
  const ffmpeg = spawn('ffmpeg', [
    '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file,
  ], { stdio: ['pipe', 'inherit', 'inherit'] })
  const finished = new Promise((resolve, reject) => {
    ffmpeg.on('error', () => reject(new Error('ffmpeg is missing (brew install ffmpeg)')))
    ffmpeg.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))))
  })

  log(`rendering ${frames} frames at ${width}x${height} ${useTimeline ? 'replaying' : 'through'} ${path_.join(' > ')}`)
  const started = Date.now()
  await page.evaluate(async ([w, h, ms]) => {
    await window.craft.waitUntilReady(ms)
    window.craft.beginFrames(w, h)
  }, [width, height, timeout])
  try {
    for (let f = 0; f < frames; f++) {
      const shot = useTimeline
        ? timelineShot(set.timeline, byName, f / fps, fullShot)
        : glide(shots, frames === 1 ? 0 : f / (frames - 1), ramp)
      const data = await page.evaluate((s) => window.craft.renderFrame(s, { format: 'jpeg', quality: 0.95 }), shot)
      if (!ffmpeg.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ffmpeg.stdin.once('drain', r))
      if (f % fps === fps - 1) log(`${f + 1}/${frames} frames`)
    }
  } finally {
    await page.evaluate(() => window.craft.endFrames())
    ffmpeg.stdin.end()
  }
  await finished
  log(`done in ${((Date.now() - started) / 1000).toFixed(0)} s`)
  return { set: set.name, through: path_, files: [file] }
}

async function capture(url, values, timeout) {
  if (!url) fail('capture needs a URL: npm run craft -- capture https://example.com --device iphone-17-pro')
  const deviceId = values.device ?? DEFAULT_DEVICE
  // Screen sizes come from the app's device list (src/utils/constants.ts)
  const constants = await fs.readFile(path.join(ROOT, 'src', 'utils', 'constants.ts'), 'utf8')
  const block = constants.split(`id: '${deviceId}'`)[1]
  const match = block && /screenResolution: \{ width: (\d+), height: (\d+) \}/.exec(block)
  if (!match) fail(`Unknown device "${deviceId}". Run catalog for the list.`)
  const screen = { width: Number(match[1]), height: Number(match[2]) }
  const mobile = !DEVICE_SHOT_SETS[deviceId] || deviceId === 'apple-watch-ultra-2'
  const scale = mobile ? 3 : 2
  const viewport = { width: Math.round(screen.width / scale), height: Math.round(screen.height / scale) }

  const browser = await chromium.launch({ headless: !values.headed })
  try {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: scale,
      isMobile: mobile,
      hasTouch: mobile,
      userAgent: mobile
        ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1'
        : undefined,
    })
    const page = await context.newPage()
    page.setDefaultTimeout(timeout)
    await page.goto(url, { waitUntil: 'networkidle' }).catch(() => page.goto(url, { waitUntil: 'load' }))
    // A strict site policy can refuse this; at worst a scrollbar shows
    await page.addStyleTag({ content: '::-webkit-scrollbar { display: none !important }' }).catch(() => {})
    await page.waitForTimeout(Number(values.wait ?? 2500))
    const outDir = path.resolve(values.out ?? 'craft-out')
    await fs.mkdir(outDir, { recursive: true })
    const name = values.name ?? new URL(url).hostname.replace(/^www\./, '')
    const file = await uniquePath(path.join(outDir, `${name} - ${deviceId}.png`))
    await page.screenshot({ path: file })
    log(`captured ${viewport.width}x${viewport.height} at ${scale}x for a ${screen.width}x${screen.height} screen`)
    return { device: deviceId, screen, files: [file] }
  } finally {
    await browser.close()
  }
}

const LABEL_FONT = '/System/Library/Fonts/Helvetica.ttc'

function run(cmd, args) {
  const result = spawnSync(cmd, args, { encoding: 'utf8' })
  if (result.error || result.status !== 0) fail(`${cmd} failed: ${result.stderr || result.error?.message}`)
  return result.stdout
}

// The part of a file name after the last " - ", which both tools use for the shot name
const shotKey = (file) => path.parse(file).name.split(' - ').pop().trim().toLowerCase()

async function compare(values) {
  if (!values.ultramock || !values.craft) fail('compare needs --ultramock <folder> and --craft <folder>')
  const outDir = path.resolve(values.out ?? 'craft-out/compare')
  await fs.mkdir(outDir, { recursive: true })
  const list = async (dir) => (await fs.readdir(dir)).filter((f) => !f.startsWith('.')).map((f) => path.join(dir, f))
  const [um, cr] = await Promise.all([list(path.resolve(values.ultramock)), list(path.resolve(values.craft))])
  const isStill = (f) => /\.(png|jpe?g|webp)$/i.test(f) && !/contact-sheet|side-by-side|frames/i.test(f)
  const craftStills = new Map(cr.filter(isStill).map((f) => [shotKey(f), f]))
  const pairs = um.filter(isStill).map((f) => [f, craftStills.get(shotKey(f))]).filter(([, c]) => c)
  const result = { pairs: pairs.map(([u]) => shotKey(u)), files: [] }

  if (pairs.length) {
    const sheet = await uniquePath(path.join(outDir, 'stills-side-by-side.jpg'))
    run('magick', ['montage', ...pairs.flatMap(([u, c]) => ['-label', `Ultramock: ${shotKey(u)}`, u, '-label', `Craft: ${shotKey(c)}`, c]),
      '-tile', '2x', '-geometry', '1280x720+10+10', '-font', LABEL_FONT, '-pointsize', '26',
      '-background', '#1c1c1c', '-fill', '#e8e8e8', sheet])
    result.files.push(sheet)
  }

  const [umVideo] = um.filter((f) => /\.(mp4|mov|webm)$/i.test(f))
  const [crVideo] = cr.filter((f) => /\.(mp4|mov|webm)$/i.test(f) && !/side-by-side/i.test(f))
  if (umVideo && crVideo) {
    const labels = await fs.mkdtemp(path.join(outDir, '.labels-'))
    for (const name of ['Ultramock', 'Craft']) {
      run('magick', ['-background', '#000000a0', '-fill', 'white', '-font', LABEL_FONT, '-pointsize', '34', `label: ${name} `, path.join(labels, `${name}.png`)])
    }
    const video = await uniquePath(path.join(outDir, 'side-by-side.mp4'))
    run('ffmpeg', ['-v', 'error', '-y', '-i', umVideo, '-i', crVideo, '-i', path.join(labels, 'Ultramock.png'), '-i', path.join(labels, 'Craft.png'),
      '-filter_complex', '[0:v]scale=1920:1080,fps=60[a];[1:v]scale=1920:1080,fps=60[b];[a][2:v]overlay=24:24[a2];[b][3:v]overlay=24:24[b2];[a2][b2]hstack=inputs=2[v]',
      '-map', '[v]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', video])
    // Six frames from each, at the same share of their length
    const rows = []
    for (const [i, file] of [umVideo, crVideo].entries()) {
      const duration = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]))
      const frames = []
      for (const [j, share] of [0.05, 0.22, 0.39, 0.56, 0.73, 0.9].entries()) {
        const frame = path.join(labels, `f${i}-${j}.png`)
        run('ffmpeg', ['-v', 'error', '-y', '-ss', String(duration * share), '-i', file, '-frames:v', '1', '-vf', 'scale=640:-2', frame])
        frames.push(frame)
      }
      const row = path.join(labels, `row${i}.png`)
      run('magick', [...frames, '+append', row])
      rows.push(row)
    }
    const sheet = await uniquePath(path.join(outDir, 'video-frames.jpg'))
    run('magick', ['-font', LABEL_FONT, '-pointsize', '24', '-fill', 'white', '-background', '#1c1c1c',
      '(', `label:Ultramock: ${path.basename(umVideo)}`, rows[0], '-append', ')',
      '(', `label:Craft: ${path.basename(crVideo)}`, rows[1], '-append', ')', '-append', sheet])
    await fs.rm(labels, { recursive: true })
    result.files.push(video, sheet)
  }
  if (!result.files.length) fail('Found nothing to pair: no stills with matching shot names and no videos')
  return result
}

async function exportOnce(page, kind, destination, timeout) {
  const downloadPromise = page.waitForEvent('download', { timeout: timeout * 4 })
  const { videoDurationMs } = await page.evaluate((k) => window.craft.startExport(k), kind)
  if (videoDurationMs) log(`recording ${(videoDurationMs / 1000).toFixed(1)} s of video in real time`)
  // The app shows why an export failed instead of sending a file
  const failed = page.evaluate(async () => {
    for (;;) {
      const { exportError, busy } = await window.craft.status()
      if (exportError || !busy) return exportError
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }).then((message) => {
    if (message) throw new Error(message)
    return downloadPromise
  })
  failed.catch(() => {}) // the page can also close while this is still watching
  const download = await Promise.race([downloadPromise, failed])
  const ext = path.extname(download.suggestedFilename())
  const file = await uniquePath(`${destination}${ext}`)
  await download.saveAs(file)
  return file
}

async function render(values, page, timeout) {
  const inputs = values.input ?? []
  if (!inputs.length) fail('render needs at least one --input')
  const media = await Promise.all(inputs.map(readMedia))
  const hasVideo = media.some((m) => m.type.startsWith('video/'))
  if (hasVideo && media.length > 1) fail('A video has to be the only --input')
  if (hasVideo && values.angles) fail('--angles works with images only')

  const setups = await resolveSetups(values, page)
  const background = values.background ? await readMedia(values.background) : null
  const outDir = path.resolve(values.out ?? 'craft-out')
  await fs.mkdir(outDir, { recursive: true })

  const loaded = await page.evaluate((files) => window.craft.loadMedia(files), media)
  const names = hasVideo ? [path.parse(inputs[0]).name] : loaded.screenshots
  const files = []

  for (const { label, setup } of setups) {
    // Let the reset's camera move finish first, or it overrides the setup's camera
    await page.evaluate(async (ms) => {
      window.craft.resetSetup()
      await window.craft.waitUntilReady(ms)
    }, timeout)
    // Camera last: changing the device or lighting reloads the scene, and the reload
    // snaps the camera back to the default angle after a reset
    const camera = Object.fromEntries(Object.entries(setup).filter(([key]) => CAMERA_KEYS.includes(key)))
    const scene = Object.fromEntries(Object.entries(setup).filter(([key]) => !CAMERA_KEYS.includes(key)))
    await page.evaluate(async ([s, ms]) => {
      window.craft.applySetup(s)
      await window.craft.waitUntilReady(ms)
    }, [scene, timeout])
    await page.evaluate((c) => window.craft.applySetup(c), camera)
    if (background) await page.evaluate((file) => window.craft.setBackgroundImage(file), background)

    for (let i = 0; i < names.length; i++) {
      if (!hasVideo) await page.evaluate((index) => window.craft.selectScreenshot(index), i)
      await page.evaluate((ms) => window.craft.waitUntilReady(ms), timeout)
      const base = [values.name && names.length === 1 ? values.name : (values.name ? `${values.name}-${names[i]}` : names[i]), label]
        .filter(Boolean)
        .join('-')
      const kind = hasVideo ? 'video' : values.angles ? 'angles' : 'image'
      const destination = path.join(outDir, kind === 'angles' ? `${base}-angles` : base)
      log(`exporting ${path.basename(destination)}${label ? ` (setup ${label})` : ''}`)
      files.push(await exportOnce(page, kind, destination, timeout))
    }
  }
  return { files }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      setup: { type: 'string', multiple: true },
      set: { type: 'string', multiple: true },
      input: { type: 'string', multiple: true },
      background: { type: 'string' },
      out: { type: 'string' },
      name: { type: 'string' },
      angles: { type: 'boolean' },
      url: { type: 'string' },
      viewport: { type: 'string', default: '1440x900' },
      headed: { type: 'boolean' },
      timeout: { type: 'string', default: '120000' },
      device: { type: 'string' },
      shots: { type: 'string' },
      only: { type: 'string' },
      through: { type: 'string' },
      seconds: { type: 'string' },
      fps: { type: 'string' },
      size: { type: 'string' },
      format: { type: 'string' },
      wait: { type: 'string' },
      ultramock: { type: 'string' },
      craft: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  const command = positionals[0]
  if (values.help || !command) {
    process.stdout.write(HELP)
    return
  }
  if (!['catalog', 'setup', 'render', 'video', 'capture', 'from-ultramock', 'compare'].includes(command)) fail(`Unknown command "${command}". Run with --help.`)
  if (values.device) values.set = [...(values.set ?? []), `deviceId=${values.device}`]

  const match = /^(\d+)x(\d+)$/.exec(values.viewport)
  if (!match) fail('--viewport must look like 1440x900')
  const viewport = { width: Number(match[1]), height: Number(match[2]) }
  const timeout = Number(values.timeout)

  if (command === 'from-ultramock') {
    if (!positionals[1]) fail('from-ultramock needs the saved project file')
    const set = toCraftSet(parseProject(await fs.readFile(positionals[1], 'utf8')))
    const file = values.out ? await uniquePath(path.resolve(values.out)) : null
    if (file) {
      await fs.mkdir(path.dirname(file), { recursive: true })
      await fs.writeFile(file, `${JSON.stringify(set, null, 1)}\n`)
      log(`saved ${file}`)
    }
    const summary = { device: set.setup.deviceId, shots: set.video, keyframeShots: set.shots.length - set.video.length,
      seconds: timelineSeconds(set.timeline), unsupported: set.unsupported, files: [file] }
    process.stdout.write(`${JSON.stringify(file ? summary : set, null, 2)}\n`)
    return
  }
  if (command === 'compare') {
    process.stdout.write(`${JSON.stringify(await compare(values), null, 2)}\n`)
    return
  }
  if (command === 'capture') {
    process.stdout.write(`${JSON.stringify(await capture(positionals[1], values, timeout), null, 2)}\n`)
    return
  }

  const server = values.url ? null : await startServer()
  const url = values.url ?? server.url
  log(`using ${url}`)
  const { browser, page } = await openCraft({ url, viewport, headed: values.headed, timeout })

  try {
    let result
    if (command === 'catalog') {
      result = await page.evaluate(() => window.craft.catalog())
    } else if (command === 'setup') {
      const [{ setup }] = await resolveSetups({ ...values, setup: values.setup?.slice(0, 1) }, page)
      result = await page.evaluate((s) => {
        window.craft.applySetup(s)
        return window.craft.getSetup()
      }, setup)
      if (values.out) {
        const file = await uniquePath(path.resolve(values.out))
        await fs.writeFile(file, `${JSON.stringify(result, null, 2)}\n`)
        log(`saved ${file}`)
      }
    } else if (command === 'video') {
      result = await renderVideo(values, page, timeout)
    } else if (values.shots) {
      result = await renderShots(values, page, timeout)
    } else {
      result = await render(values, page, timeout)
    }
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
  } finally {
    await browser.close()
    await server?.close()
  }
}

// Errors from inside the page arrive with Playwright's prefix and a stack
main().catch((error) => fail(error.message.replace(/^page\.evaluate: (Error: )?/, '').replace(/\n {4}at .*/s, '')))
