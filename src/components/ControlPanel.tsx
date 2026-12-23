import { useState } from 'react'
import { X } from 'lucide-react'
import { mod } from '../utils/keyboard'
import { IconButton } from './controls'
import { ExportFooter, ExportTab } from './ExportTab'
import { MockupTab } from './MockupTab'

const TABS = [
  { id: 'mockup', label: 'Mockup' },
  { id: 'export', label: 'Export' },
] as const

export function ControlPanel({ hidden, onHide }: { hidden: boolean; onHide: () => void }) {
  const [active, setActive] = useState<(typeof TABS)[number]['id']>('mockup')

  return (
    <aside className="craft-surface craft-panel" aria-label="Controls" inert={hidden}>
      <h1 className="sr-only">Craft Mockups</h1>
      <header className="craft-panel-head">
        <div
          className="craft-chips flex-1"
          role="tablist"
          aria-label="Controls"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
            e.stopPropagation()
            const i = TABS.findIndex((t) => t.id === active) + (e.key === 'ArrowRight' ? 1 : -1)
            const next = TABS[(i + TABS.length) % TABS.length].id
            setActive(next)
            document.getElementById(`craft-tab-${next}`)?.focus()
          }}
        >
          {TABS.map(({ id, label }) => (
            <button
              type="button"
              key={id}
              id={`craft-tab-${id}`}
              role="tab"
              aria-selected={active === id}
              aria-controls={`craft-panel-${id}`}
              tabIndex={active === id ? 0 : -1}
              onClick={() => setActive(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <IconButton label="Hide controls" shortcut={mod('\\')} icon={X} onClick={onHide} />
      </header>

      {/* Mockup stays mounted, so it keeps its open menu and scroll position */}
      <div id="craft-panel-mockup" role="tabpanel" aria-labelledby="craft-tab-mockup" className="craft-panel-scroll" hidden={active !== 'mockup'}>
        <MockupTab />
      </div>
      {active === 'export' && (
        <div id="craft-panel-export" role="tabpanel" aria-labelledby="craft-tab-export" className="craft-panel-scroll">
          <ExportTab />
        </div>
      )}
      <ExportFooter />
    </aside>
  )
}
