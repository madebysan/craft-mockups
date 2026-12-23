import { useEffect, useRef } from 'react'
import { Coffee, X } from 'lucide-react'

interface AboutModalProps {
  open: boolean
  onClose: () => void
}

const SUPPORT_URL = 'https://buymeacoffee.com/madebysan'

// Required attribution for the CC BY 4.0 device models (see THIRD_PARTY_NOTICES.md)
const MODEL_CREDITS = [
  { title: 'iPhone 17 Pro', author: 'Ranguel', url: 'https://sketchfab.com/3d-models/iphone-17-pro-4541aa8a28324b33a2baaf81d263aaec' },
  { title: 'Samsung Galaxy S25 Ultra', author: 'Roberto Domínguez', url: 'https://sketchfab.com/3d-models/s-amsung-galaxy-s25-ultra-galaxy-9cdcd5cff5e9496e88820d306acf4455' },
  { title: 'Samsung S26 Ultra', author: 'Sagar Modi', url: 'https://sketchfab.com/3d-models/samsung-s26-ultra-7ff228963ea446f39f46a5541f71e352' },
  { title: 'iPhone 18 Pro Max', author: 'Ranguel', url: 'https://sketchfab.com/3d-models/iphone-18-pro-max-00c7189b1cb84cc79dc4d919400f3f03' },
  { title: 'iPhone Duo 3D Model - By Pikkme Studio', author: 'PikkmeStudios', url: 'https://sketchfab.com/3d-models/iphone-duo-3d-model-by-pikkme-studio-d2ca6bff92c141d1b1c5759b19d533e0' },
  { title: 'Rugged Smartphone', author: 'RunemarkStudio', url: 'https://sketchfab.com/3d-models/rugged-smartphone-f714eba592754051a4fa4539e197cc12' },
  { title: 'Macbook Air', author: 'Jakob', url: 'https://sketchfab.com/3d-models/macbook-air-5d42afbf23314921aed849ef7afc863c' },
  { title: 'Apple Macbook Air 15 (Space Gray) 2023', author: 'akshatmittal', url: 'https://sketchfab.com/3d-models/apple-macbook-air-15-space-gray-2023-e8d82e341c794141a2561c2c9d01d79e' },
  { title: 'Laptop Dell Latitude 5400', author: 'Yolala3D | Y3D', url: 'https://sketchfab.com/3d-models/laptop-dell-latitude-5400-c3dfc53a600e427c9db9be83aec9860d' },
  { title: 'HP Elitebook Laptop', author: 'lazercar', url: 'https://sketchfab.com/3d-models/hp-elitebook-laptop-137a3e8ca97c40f9916e34d2b0c07a9a' },
  { title: 'Nothing Phone 2', author: 'LagzDesign', url: 'https://sketchfab.com/3d-models/nothing-phone-2-99342aa3155143f5aed93dba6ed64d83' },
  { title: 'Ipad pro 13in silver m4', author: 'polyman Studio', url: 'https://sketchfab.com/3d-models/ipad-pro-13in-silver-m4-8a113340443e49d3b905ab9f0b45efd6' },
  { title: 'Apple Watch Ultra 2', author: 'polyman Studio', url: 'https://sketchfab.com/3d-models/apple-watch-ultra-2-f33263c457664b43909200c5ed5e6fa2' },
]

export function AboutModal({ open, onClose }: AboutModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (open) {
      const activeElement = document.activeElement
      if (activeElement instanceof HTMLElement && !dialogRef.current?.contains(activeElement)) {
        previousFocus.current = activeElement
      }
      closeButtonRef.current?.focus()
    } else if (previousFocus.current) {
      previousFocus.current.focus()
      previousFocus.current = null
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex pointer-events-auto items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        tabIndex={-1}
        className="craft-surface craft-dialog craft-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-start justify-between gap-4">
          <h2 id="about-title" className="craft-title !text-[14px]">Craft Mockups</h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close About"
            className="craft-icon-button"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
        <p className="text-[13px] text-[var(--craft-muted)] mb-4">3D device mockup tool</p>

        <p className="text-[13px] text-[var(--craft-text)] leading-relaxed mb-4">
          Drop in a screenshot, pick a device and angle, and export
          production-ready mockups in seconds. Real 3D rendering with
          customizable lighting, backgrounds, and camera presets.
        </p>

        <div className="craft-meta mb-4">
          <p className="mb-1">
            3D models (
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noreferrer"
              className="text-[var(--craft-muted)] underline underline-offset-4 hover:text-[var(--craft-ink)]"
            >
              CC BY 4.0
            </a>
            , via Sketchfab, modified):
          </p>
          <ul className="space-y-0.5">
            {MODEL_CREDITS.map((m) => (
              <li key={m.url}>
                <a
                  href={m.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--craft-muted)] underline underline-offset-4 hover:text-[var(--craft-ink)]"
                >
                  {m.title}
                </a>{' '}
                by {m.author}
              </li>
            ))}
          </ul>
          <p className="mt-1">Lighting from Poly Haven (CC0).</p>
        </div>

        <p className="craft-meta mb-4">
          Made by{' '}
          <a
            href="https://santiagoalonso.com"
            target="_blank"
            rel="noreferrer"
            className="text-[var(--craft-muted)] underline underline-offset-4 hover:text-[var(--craft-ink)]"
          >
            santiagoalonso.com
          </a>
        </p>

        <div className="flex items-center justify-between gap-3">
          <a
            href={SUPPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="craft-button flex-1 no-underline"
          >
            <Coffee size={13} aria-hidden="true" />
            <span>Buy me a coffee</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            className="craft-button flex-1"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
