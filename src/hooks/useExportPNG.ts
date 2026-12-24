import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useAppStore, type AppState } from '../store/appStore'
import { CANVAS_SIZES, CAMERA_PRESETS, framePreset } from '../utils/constants'
import { activeVideoElement } from '../scene/UniversalDeviceModel'
import { setSceneGetter, beginFrames, renderFrame, endFrames, renderView, holdRecording, startRecordingCanvas, stopRecordingCanvas } from '../render/finish'

function getExportName() {
  const now = new Date()
  const date = now.toISOString().slice(0, 10) // YYYY-MM-DD
  const time = now.toTimeString().slice(0, 5).replace(':', '') // HHMM
  return `mockup-${date}-${time}`
}

const MAX_WEBP_SIZE = 16383

function getExportDimensions(canvasSize: string, exportMultiplier: number, viewportSize: { width: number; height: number }, maxSize: number) {
  const preset = CANVAS_SIZES.find((s) => s.id === canvasSize)
  if (preset && preset.width > 0) {
    return { width: preset.width, height: preset.height }
  }
  const width = viewportSize.width * exportMultiplier
  const height = viewportSize.height * exportMultiplier
  // Past the GPU's largest texture nothing is drawn, so a huge window exports a little smaller
  const fit = Math.min(maxSize / width, maxSize / height)
  return fit < 1 ? { width: Math.floor(width * fit), height: Math.floor(height * fit) } : { width, height }
}

// Every image export draws through the shared renderer (src/render/finish.ts), so it
// matches the preview: blur, effects and background included.
async function frameBlob(format: 'png' | 'jpeg' | 'webp' = 'png', quality?: number): Promise<Blob> {
  const data = renderFrame(null, { format, quality })
  return (await fetch(`data:image/${format};base64,${data}`)).blob()
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

// Module-scoped so cancel can access it
let activeRecorder: MediaRecorder | null = null
let activeRecordingTimer: ReturnType<typeof setTimeout> | null = null
let discardRecording = false
let renderingImages = false

/** Exports and recordings share the 3D canvas, so a new one is ignored until the last has finished. */
export function isExporting() {
  return renderingImages || activeRecorder !== null
}

function showFailure(message: string, error: unknown) {
  console.error(error)
  useAppStore.setState({ exportError: message })
}

/** Runs an image export unless something else is exporting */
async function exportImages(run: () => Promise<void>) {
  if (isExporting()) return
  renderingImages = true
  useAppStore.setState({ exportError: null })
  try {
    await run()
  } catch (error) {
    showFailure('Export failed. Try a smaller size.', error)
  } finally {
    renderingImages = false
  }
}

function stopRecorder(discard: boolean) {
  if (activeRecordingTimer) {
    clearTimeout(activeRecordingTimer)
    activeRecordingTimer = null
  }
  if (activeRecorder?.state !== 'recording') return
  discardRecording = discard
  activeRecorder.stop()
}

export function cancelExport() {
  stopRecorder(true)
  useAppStore.getState().setBulkExportProgress(null)
}

export function stopAndSaveExport() {
  stopRecorder(false)
}

const BITRATES = { max: 16_000_000, medium: 8_000_000, low: 4_000_000 }

/** Records the finished frames at the chosen frame rate and quality; stopping saves a WebM */
function startRecorder(recording: Partial<AppState>): MediaRecorder | null {
  const { videoExportFps, videoExportQuality } = useAppStore.getState()
  const finish = () => {
    // A recorder can also stop by itself; its timer must not end the next recording
    if (activeRecordingTimer) clearTimeout(activeRecordingTimer)
    activeRecordingTimer = null
    activeRecorder = null
    stopRecordingCanvas()
    useAppStore.setState({ isRecording: false, bulkExportProgress: null })
  }
  try {
    const recorder = new MediaRecorder(startRecordingCanvas(videoExportFps).captureStream(), {
      mimeType: 'video/webm;codecs=vp9',
      videoBitsPerSecond: BITRATES[videoExportQuality],
    })
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    recorder.onstop = () => {
      finish()
      if (discardRecording) return
      if (chunks.length) download(new Blob(chunks, { type: 'video/webm' }), `${getExportName()}.webm`)
      else showFailure(VIDEO_FAILED, new Error('The recording is empty'))
    }
    discardRecording = false
    recorder.start()
    activeRecorder = recorder
    useAppStore.setState({ ...recording, exportError: null })
    return recorder
  } catch (error) {
    finish()
    showFailure(VIDEO_FAILED, error)
    return null
  }
}

const VIDEO_FAILED = 'Could not record video in this browser.'

/** Runs `ready` once a frame from after the rewind can be drawn, or after 3 seconds without one */
function onRewound(video: HTMLVideoElement, ready: () => void, signal: AbortSignal) {
  const timer = setTimeout(ready, 3000)
  signal.addEventListener('abort', () => clearTimeout(timer))
  const check: VideoFrameRequestCallback = (_now, frame) => {
    if (signal.aborted) return
    // A frame ahead of the clip's position is a late one from before the rewind
    if (video.seeking || frame.mediaTime > video.currentTime + 0.1) video.requestVideoFrameCallback(check)
    else ready()
  }
  video.requestVideoFrameCallback(check)
}

/** Records the video on the device from its first frame to its last */
function exportVideo() {
  const video = activeVideoElement
  const recorder = startRecorder({ bulkExportProgress: 'Recording video...' })
  if (!recorder) return
  if (!video) {
    activeRecordingTimer = setTimeout(stopAndSaveExport, 5000)
    return
  }

  holdRecording(true)
  const done = new AbortController()
  const { signal } = done
  const stopAtEnd = () => {
    holdRecording(false)
    // Leaves time to draw the last frame
    activeRecordingTimer = setTimeout(stopAndSaveExport, 50)
  }
  // The clip's own end is what counts: a slow computer plays it later than a timer expects
  video.loop = false
  video.addEventListener('ended', stopAtEnd, { signal })
  video.addEventListener('error', stopAndSaveExport, { signal })
  video.addEventListener('emptied', stopAndSaveExport, { signal })
  // A damaged file can stall without ending
  let lastTime = -1
  const stalled = setInterval(() => {
    if (!document.hidden && video.currentTime === lastTime) stopAndSaveExport()
    lastTime = video.currentTime
  }, 5000)
  recorder.addEventListener('stop', () => {
    done.abort()
    clearInterval(stalled)
    if (video.paused) video.play().catch(() => {})
    video.loop = true
  })

  onRewound(video, () => holdRecording(false), signal)
  video.currentTime = 0
  video.play().catch(() => {})
}

export function ExportHandler() {
  const { gl, camera, size } = useThree()
  const getScene = useThree((s) => s.get)
  useEffect(() => setSceneGetter(getScene), [getScene])
  const exportTrigger = useAppStore((s) => s.exportTrigger)
  const exportMultiplier = useAppStore((s) => s.exportMultiplier)
  const canvasSize = useAppStore((s) => s.canvasSize)
  const exportFormat = useAppStore((s) => s.exportFormat)
  const jpegQuality = useAppStore((s) => s.jpegQuality)
  const batchExportTrigger = useAppStore((s) => s.batchExportTrigger)
  const videoExportTrigger = useAppStore((s) => s.videoExportTrigger)
  const maxSize = gl.capabilities.maxTextureSize

  // Single export — image or video depending on source
  useEffect(() => {
    if (exportTrigger === 0) return

    if (isExporting()) return
    if (useAppStore.getState().videoUrl) {
      exportVideo()
      return
    }

    // Image export
    const { width: targetWidth, height: targetHeight } = getExportDimensions(canvasSize, exportMultiplier, size, exportFormat === 'webp' ? Math.min(maxSize, MAX_WEBP_SIZE) : maxSize)
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat
    const quality = exportFormat === 'jpeg' ? jpegQuality : undefined
    exportImages(async () => {
      const blob = await renderView({ width: targetWidth, height: targetHeight, format: exportFormat, quality })
      download(blob, `${getExportName()}-${targetWidth}x${targetHeight}.${ext}`)
    })
  }, [exportTrigger])

  // Batch export (all angle presets → zip)
  useEffect(() => {
    if (batchExportTrigger === 0) return

    async function doBatchExport() {
      const store = useAppStore.getState()
      const JSZip = (await import('jszip')).default
      const zip = new JSZip()
      const { width: targetWidth, height: targetHeight } = getExportDimensions(store.canvasSize, store.exportMultiplier, size, maxSize)
      const name = getExportName()

      // The frame session restores the camera when it ends
      beginFrames(targetWidth, targetHeight)
      try {
        for (const preset of CAMERA_PRESETS) {
          const { position, target } = framePreset(preset, store.cameraFov)
          camera.position.set(...position)
          camera.lookAt(...target)
          zip.file(`${name}-${preset.id}.png`, await frameBlob())
        }
      } finally {
        endFrames()
      }

      download(await zip.generateAsync({ type: 'blob' }), `${name}-all-angles.zip`)
    }

    exportImages(doBatchExport)
  }, [batchExportTrigger])

  // Copy to clipboard
  const copyToClipboardTrigger = useAppStore((s) => s.copyToClipboardTrigger)

  useEffect(() => {
    if (copyToClipboardTrigger === 0) return

    const store = useAppStore.getState()
    const { width: targetWidth, height: targetHeight } = getExportDimensions(store.canvasSize, store.exportMultiplier, size, maxSize)
    let image: Blob | null = null
    exportImages(async () => {
      image = await renderView({ width: targetWidth, height: targetHeight, format: 'png' })
    })
      .then(() => image && navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]))
      .catch(() => {
        // Fallback: silently fail if clipboard API not available
      })
  }, [copyToClipboardTrigger])

  // Video export — records the canvas stream for the duration of the video
  useEffect(() => {
    if (videoExportTrigger === 0) return

    const store = useAppStore.getState()

    // Toggle: if already recording, stop and process
    if (store.isRecording) {
      store.setBulkExportProgress('Processing video...')
      store.setIsRecording(false)
      stopAndSaveExport()
      return
    }

    if (!isExporting()) startRecorder({ isRecording: true })
  }, [videoExportTrigger])

  return null
}
