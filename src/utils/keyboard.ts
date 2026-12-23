/** True while the user is typing, so single-key shortcuts must stay quiet. Sliders and color wells don't count. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  return target instanceof HTMLInputElement && !['range', 'color', 'file', 'checkbox'].includes(target.type)
}

const isMac = navigator.platform.toLowerCase().includes('mac')

/** Shortcut label for the current platform, e.g. ⌘Z or Ctrl+Z */
export const mod = (key: string) => (isMac ? `⌘${key}` : `Ctrl+${key}`)
