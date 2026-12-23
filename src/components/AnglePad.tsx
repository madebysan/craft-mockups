import { useRef, useState } from 'react'
import { useAppStore } from '../store/appStore'

// Straight overhead has no defined "up", so the pad stops just short of it
const RANGE = { h: 90, v: 85 }
const SNAP = 3

const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v))
const snap = (v: number) => (Math.abs(v) < SNAP ? 0 : Math.round(v))

/** Drag the dot to look at the device from that side. The canvas can still be dragged all the way round. */
export function AnglePad() {
  const h = useAppStore((s) => s.cameraRotateH)
  const v = useAppStore((s) => s.cameraRotateV)
  const setCameraRotation = useAppStore((s) => s.setCameraRotation)
  const ref = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)

  // Positive H looks from the device's left, so the dot moves the other way
  const x = -clamp(h, RANGE.h) / RANGE.h
  const y = -clamp(v, RANGE.v) / RANGE.v

  const follow = (e: React.PointerEvent) => {
    const box = ref.current!.getBoundingClientRect()
    const nx = clamp(((e.clientX - box.left) / box.width) * 2 - 1, 1)
    const ny = clamp(((e.clientY - box.top) / box.height) * 2 - 1, 1)
    setCameraRotation(snap(-nx * RANGE.h) || 0, snap(-ny * RANGE.v) || 0)
  }

  const describe = (value: number, plus: string, minus: string) =>
    value === 0 ? '' : `${Math.abs(Math.round(value))}° from ${value > 0 ? plus : minus}`

  return (
    <div className="craft-pad" data-dragging={dragging}>
      <span className="craft-pad-label" data-side="top">Top</span>
      <span className="craft-pad-label" data-side="bottom">Bottom</span>
      <span className="craft-pad-label" data-side="left">Left</span>
      <span className="craft-pad-label" data-side="right">Right</span>
      <div
        ref={ref}
        className="craft-pad-area"
        role="slider"
        tabIndex={0}
        aria-label="Viewing angle"
        aria-valuemin={-RANGE.h}
        aria-valuemax={RANGE.h}
        aria-valuenow={Math.round(h) === 0 ? 0 : -Math.round(h)}
        aria-valuetext={[describe(h, 'the left', 'the right'), describe(v, 'above', 'below')].filter(Boolean).join(', ') || 'Straight on'}
        title="Drag to turn the device, double-click for straight on"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setDragging(true)
          follow(e)
        }}
        onPointerMove={(e) => dragging && follow(e)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onDoubleClick={() => setCameraRotation(0, 0)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 15 : 5
          const move = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key]
          if (!move) return
          e.preventDefault()
          e.stopPropagation()
          setCameraRotation(clamp(h + move[0], RANGE.h), clamp(v + move[1], RANGE.v))
        }}
      >
        <span className="craft-pad-dot" style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%` }} />
      </div>
    </div>
  )
}
