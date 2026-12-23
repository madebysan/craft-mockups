import { Plus } from 'lucide-react'
import { useAppStore } from '../store/appStore'
import { BACKGROUND_IMAGES, GRADIENT_PRESETS, SOLID_COLOR_SWATCHES, type BackgroundType } from '../utils/constants'
import { ColorRow, SelectRow, SliderRow } from './controls'

const TYPES = [
  { value: 'solid', label: 'Color' },
  { value: 'gradient', label: 'Gradient' },
  { value: 'image', label: 'Image' },
  { value: 'transparent', label: 'None' },
] as const

interface Swatch {
  id: string
  name: string
  background: string
  selected: boolean
  onSelect: () => void
}

/** One strip whose swatches follow the chosen type, with "+" for your own */
function Strip({ swatches, add }: { swatches: Swatch[]; add?: React.ReactNode }) {
  return (
    <div className="craft-split">
      <div className="craft-strip" role="group" aria-label="Background">
        {swatches.map((s) => (
          <button
            type="button"
            key={s.id}
            onClick={s.onSelect}
            aria-label={s.name}
            aria-pressed={s.selected}
            title={s.name}
            style={{ background: s.background }}
          />
        ))}
      </div>
      {add}
    </div>
  )
}

export function BackgroundPicker() {
  const type = useAppStore((s) => s.backgroundType)
  const color = useAppStore((s) => s.backgroundColor)
  const gradient = useAppStore((s) => s.backgroundGradient) ?? { from: '#d8d8d2', to: '#858781', angle: 180 }
  const imageUrl = useAppStore((s) => s.backgroundImageUrl)
  const setBackgroundType = useAppStore((s) => s.setBackgroundType)
  const setColor = useAppStore((s) => s.setBackgroundColor)
  const setGradient = useAppStore((s) => s.setBackgroundGradient)
  const setImage = useAppStore((s) => s.setBackgroundImage)
  const setImageUrl = useAppStore((s) => s.setBackgroundImageUrl)

  const chooseType = (next: BackgroundType) => {
    if (next === 'image' && !imageUrl) setImageUrl(BACKGROUND_IMAGES[0].path)
    else if (next === 'gradient') setGradient(gradient.from, gradient.to, gradient.angle)
    else setBackgroundType(next)
  }

  const colors: string[] = [...SOLID_COLOR_SWATCHES]
  if (!colors.includes(color)) colors.unshift(color)

  return (
    <>
      {type === 'solid' && (
        <Strip
          swatches={colors.map((c) => ({ id: c, name: `Color ${c}`, background: c, selected: c === color, onSelect: () => setColor(c) }))}
          add={
            <label className="craft-strip-add" title="Pick a color">
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">Pick a color</span>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </label>
          }
        />
      )}
      {type === 'gradient' && (
        <>
          <Strip
            swatches={GRADIENT_PRESETS.map((g) => ({
              id: g.id,
              name: `${g.name} gradient`,
              background: `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})`,
              selected: g.from === gradient.from && g.to === gradient.to,
              onSelect: () => setGradient(g.from, g.to, g.angle),
            }))}
          />
          <div className="grid grid-cols-2 gap-[var(--craft-stack)]">
            <ColorRow label="From" value={gradient.from} onChange={(from) => setGradient(from, gradient.to, gradient.angle)} />
            <ColorRow label="To" value={gradient.to} onChange={(to) => setGradient(gradient.from, to, gradient.angle)} />
          </div>
          <SliderRow label="Angle" value={gradient.angle} defaultValue={180} min={0} max={360} step={15} unit="°" onChange={(angle) => setGradient(gradient.from, gradient.to, angle)} />
        </>
      )}
      {type === 'image' && (
        <Strip
          swatches={BACKGROUND_IMAGES.map((b) => ({
            id: b.id,
            name: `${b.name} background`,
            background: `center / cover url(${b.path})`,
            selected: b.path === imageUrl,
            onSelect: () => setImageUrl(b.path),
          }))}
          add={
            <label className="craft-strip-add" title="Upload an image">
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">Upload a background image</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) setImage(file)
                  e.target.value = ''
                }}
              />
            </label>
          }
        />
      )}
      <SelectRow label="Style" value={type} options={TYPES} onChange={chooseType} />
    </>
  )
}
