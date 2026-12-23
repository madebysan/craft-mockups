import { CircleHelp, Dices, Minus, Plus, Redo2, Undo2 } from 'lucide-react'
import { useAppStore } from '../store/appStore'
import { redo, undo, useHistoryStore } from '../store/history'
import { CAMERA } from '../utils/constants'
import { mod } from '../utils/keyboard'
import { shuffleAll } from '../utils/shuffle'
import { IconButton } from './controls'

const ZOOM_STEP = 1.15

function zoomBy(factor: number) {
  const { cameraZoom, setCameraZoom } = useAppStore.getState()
  const next = Math.min(CAMERA.maxDistance, Math.max(CAMERA.minDistance, cameraZoom / factor))
  setCameraZoom(Math.round(next * 100) / 100)
}

/** History, shuffle, zoom and help, centered under the preview */
export function CanvasToolbar({ hidden }: { hidden: boolean }) {
  const canUndo = useHistoryStore((h) => h.past.length > 0)
  const canRedo = useHistoryStore((h) => h.future.length > 0)
  const distance = useAppStore((s) => s.cameraZoom)
  const triggerResetCamera = useAppStore((s) => s.triggerResetCamera)
  const percent = Math.round((CAMERA.zoom / distance) * 100)

  return (
    <div className="craft-toolbar" role="toolbar" aria-label="Canvas tools" inert={hidden}>
      <div className="craft-surface craft-toolbar-group">
        <IconButton label="Undo" shortcut={mod('Z')} icon={Undo2} onClick={undo} disabled={!canUndo} />
        <IconButton label="Redo" shortcut={mod('⇧Z')} icon={Redo2} onClick={redo} disabled={!canRedo} />
      </div>
      <div className="craft-surface craft-toolbar-group">
        <button type="button" onClick={shuffleAll} className="craft-toolbar-button" title="Shuffle camera, background and light (S)">
          <Dices size={16} strokeWidth={1.75} aria-hidden="true" />
          Shuffle
        </button>
      </div>
      <div className="craft-surface craft-toolbar-group">
        <IconButton label="Zoom out" icon={Minus} onClick={() => zoomBy(1 / ZOOM_STEP)} disabled={distance >= CAMERA.maxDistance} />
        <button type="button" onClick={triggerResetCamera} className="craft-zoom-value" aria-label={`Zoom ${percent}%, reset camera`} title="Reset camera (R)">
          {percent}%
        </button>
        <IconButton label="Zoom in" icon={Plus} onClick={() => zoomBy(ZOOM_STEP)} disabled={distance <= CAMERA.minDistance} />
      </div>
      <div className="craft-surface craft-toolbar-group">
        <IconButton label="Help" shortcut="?" icon={CircleHelp} onClick={() => window.dispatchEvent(new Event('craft:toggle-shortcuts'))} />
      </div>
    </div>
  )
}
