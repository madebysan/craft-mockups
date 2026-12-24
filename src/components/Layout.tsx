import { useEffect, useState } from 'react'
import { ControlPanel } from './ControlPanel'
import { CanvasToolbar } from './CanvasToolbar'
import { Viewport } from './Viewport'
import { KeyboardShortcuts } from './KeyboardShortcuts'
import { MobileGate } from './MobileGate'
import { ViewportControlHint } from './ViewportControlHint'
import { ExportFrame } from './ExportFrame'
import { useAppStore } from '../store/appStore'
import { redo, undo } from '../store/history'
import { isTypingTarget, mod } from '../utils/keyboard'
import { shuffleAll } from '../utils/shuffle'

export function Layout() {
  const triggerExport = useAppStore((s) => s.triggerExport)
  const triggerResetCamera = useAppStore((s) => s.triggerResetCamera)
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768)
  const [panelsHidden, setPanelsHidden] = useState(false)

  useEffect(() => {
    function handleResize() {
      setIsMobile(window.innerWidth < 768)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // ⌘\ / Ctrl+\ hides or shows the panel and toolbar, like Figma
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault()
        setPanelsHidden((v) => !v)
        return
      }
      if (isTypingTarget(e.target)) return
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      // One export per press, and none behind an open dialog
      if ((e.key === 'e' || e.key === 'E') && !e.repeat && !document.querySelector('[aria-modal="true"]')) triggerExport()
      if (e.key === 'r' || e.key === 'R') triggerResetCamera()
      if (e.key === 's' || e.key === 'S') shuffleAll()
      // Arrow keys belong to a focused slider first
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(e.target instanceof HTMLInputElement)) {
        const state = useAppStore.getState()
        if (state.screenshots.length <= 1) return
        const idx = e.key === 'ArrowLeft'
          ? Math.max(0, state.activeScreenshotIndex - 1)
          : Math.min(state.screenshots.length - 1, state.activeScreenshotIndex + 1)
        state.setActiveScreenshot(idx)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [triggerExport, triggerResetCamera])

  // Local dev skips the gate, so the editor works in narrow panes such as Claude's browser
  if (isMobile && !import.meta.env.DEV) return <MobileGate />

  return (
    <div className="craft-shell" data-panels={panelsHidden ? 'hidden' : 'shown'}>
      <main className="craft-viewport-area">
        <Viewport />
        <ExportFrame />
        {!panelsHidden && <ViewportControlHint />}
      </main>
      <ControlPanel hidden={panelsHidden} onHide={() => setPanelsHidden(true)} />
      <CanvasToolbar hidden={panelsHidden} />
      {panelsHidden && (
        <button type="button" title={`Show controls (${mod('\\')})`} className="craft-surface craft-show-panels" onClick={() => setPanelsHidden(false)}>
          Show controls
        </button>
      )}
      <KeyboardShortcuts />
    </div>
  )
}
