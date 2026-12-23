import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../store/appStore'
import { CANVAS_SIZES } from '../utils/constants'

/**
 * Shows the part of the view a fixed-size export will contain.
 * Export keeps the camera's vertical field of view and changes only the aspect,
 * so the frame is always full height and as wide as the target aspect allows.
 */
export function ExportFrame() {
  const canvasSize = useAppStore((s) => s.canvasSize)
  const preset = CANVAS_SIZES.find((s) => s.id === canvasSize)
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const el = ref.current?.parentElement
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      setBox({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  if (!preset || preset.width === 0) return <div ref={ref} hidden />

  const frameWidth = box.height * (preset.width / preset.height)
  const overflows = frameWidth > box.width

  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 z-[5]" aria-hidden="true">
      {!overflows && box.height > 0 && (
        <div className="craft-export-frame" style={{ width: frameWidth }}>
          <span className="craft-export-frame-label">
            {preset.name} · {preset.width} × {preset.height}
          </span>
        </div>
      )}
      {overflows && (
        <span className="craft-export-frame-label !top-3">
          {preset.name} · {preset.width} × {preset.height} is wider than this window
        </span>
      )}
    </div>
  )
}
