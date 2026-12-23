import { useEffect, useState } from 'react'

/** Says how to move the view, and leaves as soon as the canvas is used */
export function ViewportControlHint() {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const hide = (e: Event) => e.target instanceof HTMLCanvasElement && setVisible(false)
    const timeout = window.setTimeout(() => setVisible(false), 12000)
    window.addEventListener('pointerdown', hide)
    window.addEventListener('wheel', hide, { passive: true })
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('pointerdown', hide)
      window.removeEventListener('wheel', hide)
    }
  }, [])

  if (!visible) return null
  return <p className="craft-surface craft-viewport-hint">Drag to rotate, Shift-drag to move, scroll to zoom</p>
}
