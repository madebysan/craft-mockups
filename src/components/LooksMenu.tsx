import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Save } from 'lucide-react'
import { useAppStore } from '../store/appStore'

const SLOTS = ['1', '2', '3', '4'] as const

/** Saved combinations of every setting, plus copy and paste between tabs or machines */
export function LooksMenu() {
  const saved = useAppStore((s) => s.savedPresets)
  const savePreset = useAppStore((s) => s.savePreset)
  const loadPreset = useAppStore((s) => s.loadPreset)
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [last, setLast] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const used = SLOTS.filter((slot) => saved[slot])
  const free = SLOTS.find((slot) => !saved[slot])

  useEffect(() => {
    if (!open) return
    ref.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const finish = (text: string) => {
    setOpen(false)
    buttonRef.current?.focus()
    setMessage(text)
    window.setTimeout(() => setMessage((cur) => (cur === text ? null : cur)), 1600)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(useAppStore.getState().copySettings())
      finish('Copied')
    } catch {
      finish('Clipboard blocked')
    }
  }

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      JSON.parse(text)
      useAppStore.getState().pasteSettings(text)
      finish('Pasted')
    } catch {
      finish('Nothing to paste')
    }
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false)
      buttonRef.current?.focus()
    }
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      const items = [...ref.current!.querySelectorAll<HTMLElement>('[role=menuitem]')]
      const i = items.indexOf(document.activeElement as HTMLElement)
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus()
    }
  }

  const store = (slot: string) => {
    savePreset(slot)
    setLast(slot)
    finish(`Saved as look ${slot}`)
  }

  return (
    <div ref={ref} className="relative" onKeyDown={onKeyDown}>
      <button ref={buttonRef} type="button" className="craft-row craft-row-select w-full" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="craft-row-label">Look</span>
        <span className="craft-row-value" role="status">{message ?? (last ? `Look ${last}` : 'Unsaved')}</span>
        <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" aria-label="Looks" className="craft-menu">
          {used.map((slot) => (
            <div key={slot} className="flex items-center">
              <button
                type="button"
                role="menuitem"
                className="craft-menu-item flex-1"
                onClick={() => {
                  loadPreset(slot)
                  setLast(slot)
                  finish(`Look ${slot}`)
                }}
              >
                Look {slot}
              </button>
              <button type="button" role="menuitem" className="craft-menu-item !px-2" aria-label={`Replace look ${slot} with the current settings`} title="Replace with the current settings" onClick={() => store(slot)}>
                <Save size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          ))}
          {free && (
            <button type="button" role="menuitem" className="craft-menu-item" onClick={() => store(free)}>
              Save as look {free}
            </button>
          )}
          <hr />
          <button type="button" role="menuitem" className="craft-menu-item" onClick={() => void copy()}>Copy settings</button>
          <button type="button" role="menuitem" className="craft-menu-item" onClick={() => void paste()}>Paste settings</button>
        </div>
      )}
    </div>
  )
}
