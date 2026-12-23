import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { useAppStore } from '../store/appStore'
import { CANVAS_SIZES, CAMERA_PRESETS, framePreset } from '../utils/constants'
import { activeVideoElement } from '../scene/UniversalDeviceModel'
import { setSceneGetter, beginFrames, renderFrame, endFrames, renderView } from '../render/finish'

function getExportName() {
  const now = new Date()
  const date = now.toISOString().slice(0, 10) // YYYY-MM-DD
  const time = now.toTimeString().slice(0, 5).replace(':', '') // HHMM
  return `mockup-${date}-${time}`
}

function getExportDimensions(canvasSize: string, exportMultiplier: number, viewportSize: { width: number; height: number }) {
  const preset = CANVAS_SIZES.find((s) => s.id === canvasSize)
  if (preset && preset.width > 0) {
    return { width: preset.width, height: preset.height }
  }
  return {
    width: viewportSize.width * exportMultiplier,
    height: viewportSize.height * exportMultiplier,
  }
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

export function cancelExport() {
  if (activeRecordingTimer) {
    clearTimeout(activeRecordingTimer)
    activeRecordingTimer = null
  }
  if (activeRecorder && activeRecorder.state === 'recording') {
    // Discard — remove the onstop handler so it doesn't save
    activeRecorder.ondataavailable = null
    activeRecorder.onstop = () => {
      useAppStore.getState().setBulkExportProgress(null)
    }
    activeRecorder.stop()
    activeRecorder = null
  }
  useAppStore.getState().setBulkExportProgress(null)
}

export function stopAndSaveExport() {
  if (activeRecordingTimer) {
    clearTimeout(activeRecordingTimer)
    activeRecordingTimer = null
  }
  if (activeRecorder && activeRecorder.state === 'recording') {
    // Stop triggers the existing onstop which saves the file
    activeRecorder.stop()
    activeRecorder = null
  }
}

const BITRATES = { max: 16_000_000, medium: 8_000_000, low: 4_000_000 }

/** Records the canvas at the chosen frame rate and quality; stopping it saves a WebM and calls onSaved */
function recordCanvas(canvas: HTMLCanvasElement, onSaved: () => void): MediaRecorder {
  const { videoExportFps, videoExportQuality } = useAppStore.getState()
  const recorder = new MediaRecorder(canvas.captureStream(videoExportFps), {
    mimeType: 'video/webm;codecs=vp9',
    videoBitsPerSecond: BITRATES[videoExportQuality],
  })
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }
  recorder.onstop = () => {
    download(new Blob(chunks, { type: 'video/webm' }), `${getExportName()}.webm`)
    onSaved()
  }
  recorder.start()
  return recorder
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
  const recorderRef = useRef<MediaRecorder | null>(null)

  // Single export — image or video depending on source
  useEffect(() => {
    if (exportTrigger === 0) return

    const store = useAppStore.getState()
    if (store.videoUrl) {
      // Get duration from the active video element
      let duration = 5000 // fallback 5 seconds
      if (activeVideoElement && isFinite(activeVideoElement.duration)) {
        duration = activeVideoElement.duration * 1000
        activeVideoElement.currentTime = 0
        activeVideoElement.play()
      }

      store.setBulkExportProgress('Recording video...')
      const recorder = recordCanvas(gl.domElement, () => store.setBulkExportProgress(null))
      activeRecorder = recorder

      activeRecordingTimer = setTimeout(() => {
        recorder.stop()
        activeRecorder = null
        activeRecordingTimer = null
      }, duration)

      return
    }

    // Image export
    const { width: targetWidth, height: targetHeight } = getExportDimensions(canvasSize, exportMultiplier, size)
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat
    const quality = exportFormat === 'jpeg' ? jpegQuality : undefined
    renderView({ width: targetWidth, height: targetHeight, format: exportFormat, quality })
      .then((blob) => download(blob, `${getExportName()}-${targetWidth}x${targetHeight}.${ext}`))
  }, [exportTrigger])

  // Batch export (all angle presets → zip)
  useEffect(() => {
    if (batchExportTrigger === 0) return

    async function doBatchExport() {
      const store = useAppStore.getState()
      const JSZip = (await import('jszip')).default
      const zip = new JSZip()
      const { width: targetWidth, height: targetHeight } = getExportDimensions(store.canvasSize, store.exportMultiplier, size)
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

    doBatchExport()
  }, [batchExportTrigger])

  // Copy to clipboard
  const copyToClipboardTrigger = useAppStore((s) => s.copyToClipboardTrigger)

  useEffect(() => {
    if (copyToClipboardTrigger === 0) return

    const store = useAppStore.getState()
    const { width: targetWidth, height: targetHeight } = getExportDimensions(store.canvasSize, store.exportMultiplier, size)
    renderView({ width: targetWidth, height: targetHeight, format: 'png' })
      .then((blob) => navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]))
      .catch(() => {
        // Fallback: silently fail if clipboard API not available
      })
  }, [copyToClipboardTrigger])

  // Video export — records the canvas stream for the duration of the video
  useEffect(() => {
    if (videoExportTrigger === 0) return

    const store = useAppStore.getState()

    // Toggle: if already recording, stop and process
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      store.setBulkExportProgress('Processing video...')
      store.setIsRecording(false)
      recorderRef.current.stop()
      return
    }

    recorderRef.current = recordCanvas(gl.domElement, () => {
      recorderRef.current = null
      useAppStore.setState({ isRecording: false, bulkExportProgress: null })
    })
    store.setIsRecording(true)
  }, [videoExportTrigger])

  return null
}
