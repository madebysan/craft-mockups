/**
 * The panel's few building blocks. Every control is the same soft filled row
 * with its name inside on the left and its value on the right.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronsUpDown, Dices, type LucideIcon } from 'lucide-react'
import type { Option } from '../utils/options'

interface SelectRowProps<T extends string> {
  label: string
  value: T
  options: readonly Option<T>[]
  onChange: (value: T) => void
}

/** The whole row opens the system menu */
export function SelectRow<T extends string>({ label, value, options, onChange }: SelectRowProps<T>) {
  return (
    <label className="craft-row craft-row-select">
      <span className="craft-row-label">{label}</span>
      <span className="craft-row-value" aria-hidden="true">{options.find((o) => o.value === value)?.label ?? value}</span>
      <ChevronsUpDown size={14} strokeWidth={1.75} aria-hidden="true" />
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  )
}

interface SliderRowProps {
  label: string
  value: number
  defaultValue: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  /** Suffix after the number, e.g. "°" or "%" */
  unit?: string
  /** Display multiplier, e.g. 100 to show 0.4 as 40 */
  scale?: number
  /** Show "Off" at zero */
  offAtZero?: boolean
}

const decimalsOf = (step: number) => (step.toString().split('.')[1] ?? '').length

/** The whole row is the slider: drag anywhere on it, double-click to reset, or click the number to type */
export function SliderRow({ label, value, defaultValue, min, max, step, onChange, unit = '', scale = 1, offAtZero }: SliderRowProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)
  const numberRef = useRef<HTMLInputElement>(null)
  const editing = draft !== null
  // Select the old number as soon as editing starts, so typing replaces it
  useLayoutEffect(() => {
    if (editing) numberRef.current?.select()
  }, [editing])
  const decimals = decimalsOf(Number((step * scale).toFixed(6)))
  const shown = offAtZero && value === 0 ? 'Off' : `${(value * scale).toFixed(decimals)}${unit}`

  const clamp = (v: number) => Math.min(max, Math.max(min, Number(v.toFixed(6))))
  const percent = (v: number) => ((clamp(v) - min) / (max - min)) * 100
  // Fill grows from zero when zero is inside the range
  const origin = percent(Math.max(min, Math.min(max, 0)))
  const at = percent(value)

  const commit = () => {
    const parsed = parseFloat((draft ?? '').replace(/[^\d.-]/g, ''))
    if (!cancelled.current && !Number.isNaN(parsed)) onChange(clamp(Math.round(parsed / scale / step) * step))
    cancelled.current = false
    setDraft(null)
  }

  return (
    <div
      className="craft-row craft-row-slider"
      data-centered={min < 0}
      style={{ '--from': `${Math.min(origin, at)}%`, '--to': `${Math.max(origin, at)}%`, '--at': `${at}%` } as React.CSSProperties}
    >
      <span className="craft-row-label" aria-hidden="true">{label}</span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={shown}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(defaultValue)}
        title="Drag to change, double-click to reset"
      />
      <input
        type="text"
        inputMode="decimal"
        aria-label={`${label} value`}
        value={draft ?? shown}
        ref={numberRef}
        onPointerDown={(e) => {
          // Focus here rather than letting the click place a caret, which would drop the selection
          if (editing) return
          e.preventDefault()
          e.currentTarget.focus()
        }}
        onFocus={() => setDraft((value * scale).toFixed(decimals))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            cancelled.current = true
            e.currentTarget.blur()
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            const next = clamp(value + (e.key === 'ArrowUp' ? step : -step) * (e.shiftKey ? 10 : 1))
            onChange(next)
            setDraft((next * scale).toFixed(decimals))
          }
        }}
        className="craft-row-number"
      />
    </div>
  )
}

interface ColorRowProps {
  label: string
  value: string
  onChange: (value: string) => void
}

export function ColorRow({ label, value, onChange }: ColorRowProps) {
  return (
    <label className="craft-row">
      <span className="craft-row-label">{label}</span>
      <span className="craft-color-dot" style={{ background: value }} />
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

interface IconButtonProps {
  label: string
  icon: LucideIcon
  onClick: () => void
  shortcut?: string
  disabled?: boolean
  className?: string
}

export function IconButton({ label, icon: Icon, onClick, shortcut, disabled, className = '' }: IconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={shortcut ? `${label} (${shortcut})` : label}
      className={`craft-icon-button ${className}`}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
    </button>
  )
}

interface GroupProps {
  title: string
  children?: React.ReactNode
  /** Adds a dice button that tries something new for this group */
  onShuffle?: () => void
  /** Fine-tuning for this group, folded away behind an Adjust button */
  adjust?: React.ReactNode
  open?: boolean
  onToggle?: () => void
}

export function Group({ title, children, onShuffle, adjust, open = false, onToggle }: GroupProps) {
  const ref = useRef<HTMLElement>(null)
  const adjustId = useId()

  // Opening a menu near the bottom of the panel brings it into view
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [open])

  return (
    <section ref={ref} className="craft-group">
      <div className="craft-group-head">
        <h2 className="craft-group-title">{title}</h2>
        {onShuffle && <IconButton label={`Shuffle ${title.toLowerCase()}`} icon={Dices} onClick={onShuffle} />}
        {adjust && (
          <button type="button" className="craft-adjust" aria-expanded={open} aria-controls={adjustId} aria-label={`Adjust ${title.toLowerCase()}`} onClick={onToggle}>
            Adjust
            <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>
      {children}
      {open && <div id={adjustId} className="craft-adjust-body">{adjust}</div>}
    </section>
  )
}
