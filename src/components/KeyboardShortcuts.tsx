import { useState, useEffect, useRef } from 'react'
import { AboutModal } from './AboutModal'
import { isTypingTarget, mod } from '../utils/keyboard'

const SHORTCUTS = [
  { key: 'Drag', description: 'Rotate' },
  { key: 'Shift drag', description: 'Move' },
  { key: 'Scroll', description: 'Zoom' },
  { key: 'R', description: 'Reset camera' },
  { key: 'S', description: 'Shuffle everything' },
  { key: '← →', description: 'Switch screenshot' },
  { key: 'E', description: 'Export' },
  { key: mod('Z'), description: 'Undo' },
  { key: mod('⇧Z'), description: 'Redo' },
  { key: mod('\\'), description: 'Hide or show controls' },
]

export function KeyboardShortcuts() {
  const [open, setOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (isTypingTarget(e.target)) return
      if (e.key === '?') setOpen((v) => !v)
    }
    function handleToggle() {
      setOpen((v) => !v)
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('craft:toggle-shortcuts', handleToggle)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('craft:toggle-shortcuts', handleToggle)
    }
  }, [])

  useEffect(() => {
    if (open) {
      previousFocus.current = document.activeElement as HTMLElement
      dialogRef.current?.focus()
    } else if (previousFocus.current) {
      previousFocus.current.focus()
      previousFocus.current = null
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open])

  if (!open) return <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kbd-shortcuts-title"
        tabIndex={-1}
        className="craft-surface craft-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="kbd-shortcuts-title" className="craft-title !text-[14px] mb-4">
          Help
        </h2>
        <div className="space-y-2.5">
          {SHORTCUTS.map((s) => (
            <div key={s.key} className="flex items-center justify-between">
              <span className="text-[13px] text-[var(--craft-muted)]">{s.description}</span>
              <kbd className="craft-kbd">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="craft-button mt-5 w-full"
          onClick={() => {
            setOpen(false)
            setAboutOpen(true)
          }}
        >
          About and credits
        </button>
      </div>
    </div>
  )
}
