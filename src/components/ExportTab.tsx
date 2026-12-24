import { useState } from 'react'
import { Check, Copy, Download, FolderArchive, RotateCcw, Square, Video } from 'lucide-react'
import { DEFAULT_SCENE_SETTINGS, useAppStore } from '../store/appStore'
import { CANVAS_SIZES } from '../utils/constants'
import { cancelExport, isExporting, stopAndSaveExport } from '../hooks/useExportPNG'
import { Group, IconButton, SelectRow, SliderRow } from './controls'
import { toOptions } from '../utils/options'

const SIZES = CANVAS_SIZES.map((s) => ({ value: s.id, label: s.width > 0 ? `${s.name} ${s.width} × ${s.height}` : 'Match window' }))
const SCALES = toOptions(['1', '2', '4'] as const, { '1': '1×', '2': '2×', '4': '4×' })
const FORMATS = toOptions(['png', 'jpeg', 'webp'] as const, { png: 'PNG', jpeg: 'JPEG', webp: 'WebP' })
const RATES = toOptions(['30', '60'] as const, { '30': '30 fps', '60': '60 fps' })
const QUALITIES = toOptions(['max', 'medium', 'low'] as const)

export function ExportTab() {
  const s = useAppStore()
  const isFixedSize = !!CANVAS_SIZES.find((c) => c.id === s.canvasSize)?.width

  return (
    <>
      <Group title="Image">
        <SelectRow label="Size" value={s.canvasSize} options={SIZES} onChange={s.setCanvasSize} />
        {!isFixedSize && (
          <SelectRow label="Resolution" value={String(s.exportMultiplier) as '1'} options={SCALES} onChange={(v) => s.setExportMultiplier(Number(v))} />
        )}
        <SelectRow label="Format" value={s.exportFormat} options={FORMATS} onChange={s.setExportFormat} />
        {s.exportFormat === 'jpeg' && (
          <SliderRow label="Quality" value={s.jpegQuality} defaultValue={0.92} min={0.5} max={1} step={0.01} scale={100} unit="%" onChange={s.setJpegQuality} />
        )}
        <button type="button" onClick={s.triggerBatchExport} className="craft-button">
          <FolderArchive size={15} strokeWidth={1.75} aria-hidden="true" />
          Export all angles
        </button>
      </Group>

      <Group title="Video">
        <SelectRow label="Frame rate" value={String(s.videoExportFps) as '30'} options={RATES} onChange={(v) => s.setVideoExportFps(Number(v))} />
        <SelectRow label="Quality" value={s.videoExportQuality} options={QUALITIES} onChange={s.setVideoExportQuality} />
        <button type="button" onClick={s.videoUrl ? s.triggerExport : s.triggerVideoExport} disabled={s.isRecording} className="craft-button">
          <Video size={15} strokeWidth={1.75} aria-hidden="true" />
          {s.videoUrl ? 'Export video' : 'Record video'}
        </button>
        <p className="craft-meta">
          {s.videoUrl ? 'Exports the full length of your video.' : 'Records the canvas until you stop. Move the camera while it runs.'}
          {s.backgroundType === 'transparent' && ' With no background, video records on black.'}
        </p>
      </Group>
    </>
  )
}

const RESETTABLE = Object.keys(DEFAULT_SCENE_SETTINGS) as (keyof typeof DEFAULT_SCENE_SETTINGS)[]

/** Always visible, on every tab */
export function ExportFooter() {
  const exportFormat = useAppStore((s) => s.exportFormat)
  const triggerExport = useAppStore((s) => s.triggerExport)
  const hasVideo = useAppStore((s) => !!s.videoUrl)
  const triggerCopyToClipboard = useAppStore((s) => s.triggerCopyToClipboard)
  const triggerVideoExport = useAppStore((s) => s.triggerVideoExport)
  const resetToDefaults = useAppStore((s) => s.resetToDefaults)
  const progress = useAppStore((s) => s.bulkExportProgress)
  const isRecording = useAppStore((s) => s.isRecording)
  const error = useAppStore((s) => s.exportError)
  const changed = useAppStore((s) => RESETTABLE.some((key) => JSON.stringify(s[key]) !== JSON.stringify(DEFAULT_SCENE_SETTINGS[key])))
  const [copied, setCopied] = useState(false)

  if (progress) {
    return (
      <div className="craft-panel-foot !flex-wrap">
        <p className="craft-meta w-full" role="status">{progress}</p>
        <button type="button" onClick={cancelExport} className="craft-button flex-1">Cancel</button>
        <button type="button" onClick={stopAndSaveExport} className="craft-button craft-button-primary flex-1">Stop and save</button>
      </div>
    )
  }

  if (isRecording) {
    return (
      <div className="craft-panel-foot">
        <button type="button" onClick={triggerVideoExport} className="craft-button craft-button-primary flex-1 !bg-[var(--craft-danger)]">
          <Square size={11} strokeWidth={0} fill="currentColor" aria-hidden="true" />
          Stop recording
        </button>
      </div>
    )
  }

  return (
    <div className={error ? 'craft-panel-foot !flex-wrap' : 'craft-panel-foot'}>
      {error && <p className="craft-meta w-full" role="status">{error}</p>}
      <IconButton label="Reset everything" icon={RotateCcw} onClick={resetToDefaults} disabled={!changed} className="craft-icon-filled" />
      <IconButton
        label={copied ? 'Copied' : 'Copy image'}
        icon={copied ? Check : Copy}
        onClick={() => {
          if (isExporting()) return
          triggerCopyToClipboard()
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1500)
        }}
        className="craft-icon-filled"
      />
      <button type="button" onClick={triggerExport} className="craft-button craft-button-primary flex-1" title="Export (E)">
        <Download size={15} strokeWidth={2} aria-hidden="true" />
        Export {hasVideo ? 'video' : FORMATS.find((f) => f.value === exportFormat)?.label}
      </button>
    </div>
  )
}
