import { DEFAULT_SCENE_SETTINGS as D, useAppStore } from '../store/appStore'
import { EFFECTS, effectAmount, type EffectName } from '../render/finish'
import { SelectRow, SliderRow } from './controls'
import { toOptions } from '../utils/options'

const FINISHES = toOptions(['polished', 'satin', 'matte'] as const)
const FLIPS = toOptions(['none', 'horizontal', 'vertical', 'both'] as const)
const BLURS = toOptions(['none', 'lens', 'tiltShift'] as const, { tiltShift: 'Tilt shift' })
const FOCUS = toOptions(['auto', 'click'] as const, { click: 'Click to set' })
const EFFECT_MAX: Record<EffectName, number> = { sharpen: 1.5, bloom: 1, vignette: 1, grain: 1 }

/** Each section's fine-tuning, shown under it by its Adjust button */
export function DeviceAdjust() {
  const s = useAppStore()
  const flip = s.flipH && s.flipV ? 'both' : s.flipH ? 'horizontal' : s.flipV ? 'vertical' : 'none'
  return (
    <>
      <SelectRow label="Frame" value={s.frameFinish} options={FINISHES} onChange={s.setFrameFinish} />
      <SelectRow
        label="Flip screenshot"
        value={flip}
        options={FLIPS}
        onChange={(v) => useAppStore.setState({ flipH: v === 'horizontal' || v === 'both', flipV: v === 'vertical' || v === 'both' })}
      />
      <SliderRow label="Screen glow" value={s.screenGlow} defaultValue={D.screenGlow} min={0} max={2} step={0.05} scale={100} unit="%" offAtZero onChange={s.setScreenGlow} />
      <SliderRow label="Fingerprints" value={s.glassSmudgeOpacity} defaultValue={D.glassSmudgeOpacity} min={0} max={0.5} step={0.01} scale={200} unit="%" offAtZero onChange={s.setGlassSmudgeOpacity} />
    </>
  )
}

/** The camera's exact numbers, its lens and its blur */
export function CameraAdjust() {
  const s = useAppStore()
  return (
    <>
      <SliderRow label="Distance" value={s.cameraZoom} defaultValue={D.cameraZoom} min={3} max={60} step={0.5} onChange={s.setCameraZoom} />
      <SliderRow label="Turn" value={s.cameraRotateH} defaultValue={D.cameraRotateH} min={-180} max={180} step={1} unit="°" onChange={s.setCameraRotateH} />
      <SliderRow label="Tilt" value={s.cameraRotateV} defaultValue={D.cameraRotateV} min={-180} max={180} step={1} unit="°" onChange={s.setCameraRotateV} />
      <SliderRow label="Roll" value={s.cameraRoll} defaultValue={D.cameraRoll} min={-180} max={180} step={1} unit="°" onChange={s.setCameraRoll} />
      <SliderRow label="Move across" value={s.cameraPanX} defaultValue={D.cameraPanX} min={-5} max={5} step={0.1} onChange={s.setCameraPanX} />
      <SliderRow label="Move up" value={s.cameraPanY} defaultValue={D.cameraPanY} min={-5} max={5} step={0.1} onChange={s.setCameraPanY} />
      <SliderRow label="Field of view" value={s.cameraFov} defaultValue={D.cameraFov} min={10} max={75} step={1} unit="°" onChange={s.setCameraFov} />
      <SelectRow label="Blur" value={s.blurMode} options={BLURS} onChange={s.setBlurMode} />
      {s.blurMode === 'lens' && (
        <>
          <SelectRow label="Focus" value={s.blurFocusMode} options={FOCUS} onChange={s.setBlurFocusMode} />
          {s.blurFocusMode === 'click' && (
            <p className="craft-meta">{s.blurFocus ? 'Click the device again to move the focus.' : 'Click the device to set the focus.'}</p>
          )}
          <SliderRow label="Blur strength" value={s.blurStrength} defaultValue={D.blurStrength} min={0} max={10} step={0.1} onChange={s.setBlurStrength} />
          <SliderRow label="Focus range" value={s.blurFocusRange} defaultValue={D.blurFocusRange} min={0.05} max={1} step={0.01} onChange={s.setBlurFocusRange} />
        </>
      )}
      {s.blurMode === 'tiltShift' && (
        <>
          <SliderRow label="Blur strength" value={s.tiltShift} defaultValue={0.5} min={0.05} max={1} step={0.05} onChange={s.setTiltShift} />
          <SliderRow label="Blur position" value={s.tiltShiftPosition} defaultValue={D.tiltShiftPosition} min={-0.5} max={0.5} step={0.01} onChange={s.setTiltShiftPosition} />
          <SliderRow label="Blur angle" value={s.tiltShiftAngle} defaultValue={D.tiltShiftAngle} min={-90} max={90} step={1} unit="°" onChange={s.setTiltShiftAngle} />
        </>
      )}
    </>
  )
}

export function LightAdjust() {
  const s = useAppStore()
  return (
    <>
      <SliderRow label="Ambient" value={s.envIntensity} defaultValue={D.envIntensity} min={0.2} max={3} step={0.1} onChange={s.setEnvIntensity} />
      <SliderRow label="Reflection" value={s.envRotation} defaultValue={D.envRotation} min={-180} max={180} step={15} unit="°" onChange={s.setEnvRotation} />
      <SliderRow label="Key light" value={s.keyLightIntensity} defaultValue={D.keyLightIntensity} min={0} max={2} step={0.05} onChange={s.setKeyLightIntensity} />
      <SliderRow label="Key angle" value={s.keyLightAngle} defaultValue={D.keyLightAngle} min={-180} max={180} step={5} unit="°" onChange={s.setKeyLightAngle} />
      <SliderRow label="Key height" value={s.keyLightHeight} defaultValue={D.keyLightHeight} min={0} max={12} step={0.5} onChange={s.setKeyLightHeight} />
      {s.showShadow && (
        <>
          <SliderRow label="Shadow" value={s.shadowOpacity} defaultValue={D.shadowOpacity} min={0} max={1} step={0.05} scale={100} unit="%" onChange={s.setShadowOpacity} />
          <SliderRow label="Shadow softness" value={s.shadowBlur} defaultValue={D.shadowBlur} min={1} max={72} step={1} onChange={s.setShadowBlur} />
        </>
      )}
    </>
  )
}

export function EffectsAdjust() {
  const s = useAppStore()
  return (
    <>
      {EFFECTS.map((name) => (
        <SliderRow
          key={name}
          label={name[0].toUpperCase() + name.slice(1)}
          value={effectAmount(s, name)}
          defaultValue={0}
          min={0}
          max={EFFECT_MAX[name]}
          step={0.01}
          scale={100}
          unit="%"
          offAtZero
          onChange={(v) => s.setEffect(name, v)}
        />
      ))}
    </>
  )
}
