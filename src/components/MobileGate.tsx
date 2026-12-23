import { Monitor } from 'lucide-react'

export function MobileGate() {
  return (
    <div className="craft-shell fixed inset-0 z-50 flex flex-col items-center justify-center px-8 text-center">
      <div className="w-14 h-14 rounded-xl bg-[var(--craft-control)] flex items-center justify-center mb-6">
        <Monitor size={24} className="text-[var(--craft-muted)]" />
      </div>

      <h1 className="craft-title mb-2">
        Desktop Required
      </h1>

      <p className="text-[13px] text-[var(--craft-muted)] leading-relaxed max-w-[280px]">
        Craft Mockups uses 3D rendering and precision controls that need a larger screen. Please open this app on a desktop or laptop.
      </p>

      <p className="craft-meta mt-10">
        Made by{' '}
        <a
          href="https://santiagoalonso.com"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--craft-muted)] underline underline-offset-4 hover:text-[var(--craft-ink)] transition-colors"
        >
          santiagoalonso.com
        </a>
      </p>
    </div>
  )
}
