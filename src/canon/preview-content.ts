import type { ComponentManifest } from '@canon/core'

type Props = Record<string, unknown>

export function resolveImportedPreview(manifest: ComponentManifest, values: Props, openUsage?: Props) {
  const matches = (manifest.preview?.examples ?? []).filter(({ when }) =>
    Object.entries(when).every(([key, value]) => values[key] === value))
  const specificity = Math.max(-1, ...matches.map(({ when }) => Object.keys(when).length))
  const best = matches.filter(({ when }) => Object.keys(when).length === specificity)
  const conflict = best.length > 1
  if (best.length === 1) return { kind: 'Declared example', props: best[0].props, conflict }
  if (openUsage) return { kind: 'Open usage', props: openUsage, conflict }

  const name = manifest.name.toLowerCase()
  if (name === 'skeleton') return { kind: 'Generated example', props: { className: 'h-10 w-full', 'aria-label': 'Loading preview' }, conflict }
  const starter: Record<string, Props> = {
    Badge: { children: 'In review' },
    Kbd: { children: 'Esc', 'aria-label': 'Escape key' },
    Separator: {},
    Slider: { defaultValue: [50], 'aria-label': 'Volume' },
    Switch: { 'aria-label': 'Notifications' },
    Toggle: { children: 'Bold' },
  }
  if (Object.hasOwn(starter, manifest.source.exportName)) {
    return { kind: 'Generated example', props: starter[manifest.source.exportName], conflict }
  }
  if (name.includes('checkbox')) return { kind: 'Generated example', props: { 'aria-label': manifest.name }, conflict }
  if (name.includes('input')) return { kind: 'Generated example', props: { 'aria-label': manifest.name, placeholder: 'Enter text' }, conflict }
  if (name.includes('button')) return { kind: 'Generated example', props: { children: manifest.name }, conflict }
  return { kind: 'Preview unavailable', props: {}, conflict }
}
