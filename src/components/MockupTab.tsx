import { useState } from 'react'
import { useAppStore } from '../store/appStore'
import { CAMERA_PRESETS, DEVICES, DEVICE_IDS, ENV_PRESETS } from '../utils/constants'
import { shuffleBackground, shuffleCamera, shuffleLight } from '../utils/shuffle'
import { CameraAdjust, DeviceAdjust, EffectsAdjust, LightAdjust } from './adjustments'
import { AnglePad } from './AnglePad'
import { BackgroundPicker } from './BackgroundPicker'
import { Group, SelectRow } from './controls'
import { toOptions } from '../utils/options'
import { LooksMenu } from './LooksMenu'
import { MediaCard } from './MediaCard'

const DEVICE_OPTIONS = DEVICE_IDS.map((id) => ({ value: id, label: DEVICES[id].name }))
const SHADOWS = toOptions(['off', 'standing', 'flat'] as const, { flat: 'Lying flat' })

/** The choices that make a mockup, each section with its fine-tuning folded away */
export function MockupTab() {
  const deviceId = useAppStore((s) => s.deviceId)
  const setDevice = useAppStore((s) => s.setDevice)
  const deviceColor = useAppStore((s) => s.deviceColor)
  const setDeviceColor = useAppStore((s) => s.setDeviceColor)
  const activePreset = useAppStore((s) => s.activePreset)
  const setActivePreset = useAppStore((s) => s.setActivePreset)
  const envPreset = useAppStore((s) => s.envPreset)
  const setEnvPreset = useAppStore((s) => s.setEnvPreset)
  const showShadow = useAppStore((s) => s.showShadow)
  const shadowMode = useAppStore((s) => s.shadowMode)
  // One Adjust menu open at a time keeps the panel short
  const [open, setOpen] = useState<string | null>(null)
  const menu = (id: string) => ({ open: open === id, onToggle: () => setOpen((cur) => (cur === id ? null : id)) })
  const colors = Object.keys(DEVICES[deviceId].colors)

  return (
    <>
      <Group title="Device" adjust={<DeviceAdjust />} {...menu('device')}>
        <MediaCard />
        <SelectRow label="Model" value={deviceId} options={DEVICE_OPTIONS} onChange={setDevice} />
        {colors.length > 1 && <SelectRow label="Finish" value={deviceColor} options={toOptions(colors)} onChange={setDeviceColor} />}
        <LooksMenu />
      </Group>

      <Group title="Camera" onShuffle={shuffleCamera} adjust={<CameraAdjust />} {...menu('camera')}>
        <AnglePad />
        <div className="craft-chips" role="group" aria-label="Ready-made angles">
          {CAMERA_PRESETS.map((preset) => (
            <button
              type="button"
              key={preset.id}
              onClick={() => setActivePreset(preset)}
              aria-label={`Angle ${preset.name}`}
              aria-pressed={activePreset?.id === preset.id}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </Group>

      <Group title="Background" onShuffle={shuffleBackground}>
        <BackgroundPicker />
      </Group>

      <Group title="Light" onShuffle={shuffleLight} adjust={<LightAdjust />} {...menu('light')}>
        <SelectRow label="Scene" value={envPreset} options={toOptions(ENV_PRESETS as readonly string[])} onChange={setEnvPreset} />
        <SelectRow
          label="Shadow"
          value={showShadow ? shadowMode : 'off'}
          options={SHADOWS}
          onChange={(v) => useAppStore.setState(v === 'off' ? { showShadow: false } : { showShadow: true, shadowMode: v })}
        />
      </Group>

      <Group title="Effects" adjust={<EffectsAdjust />} {...menu('effects')} />
    </>
  )
}
