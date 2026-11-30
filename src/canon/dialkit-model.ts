import type { BorderEvidence } from './visual-editors'
import type { DialConfig } from 'dialkit'
import type { DerivedControl } from '../../packages/runtime/src/control-derivation'

export function controlValue(control: DerivedControl) {
  if (control.control === 'switch') return Boolean(control.defaultValue)
  if (control.control === 'slider') return [Number(control.defaultValue ?? control.min ?? 0), control.min ?? 0, control.max ?? 100, 1] as [number, number, number, number]
  if (control.control === 'number') return [Number(control.defaultValue ?? 0), -1000, 1000, 1] as [number, number, number, number]
  if (['segmented', 'select', 'token', 'variant', 'state', 'breakpoint', 'icon', 'slot'].includes(control.control)) return { type: 'select' as const, options: [...(control.options ?? control.tokens ?? [])], default: String(control.defaultValue ?? control.options?.[0] ?? control.tokens?.[0] ?? '') }
  return { type: 'text' as const, default: String(control.defaultValue ?? '') }
}

const previewOwnedProps = new Set(['as', 'asChild', 'children', 'className', 'style', 'ref', 'key', 'render'])

export function isPreviewProperty({ id, control, structural }: DerivedControl) {
  return !structural && control !== 'icon' && control !== 'slot'
    && !previewOwnedProps.has(id) && !id.startsWith('token-binding:')
    && !/^(?:default|on)[A-Z]/.test(id)
}

export function propertyGroup(control: DerivedControl) {
  if (control.section === 'advanced') return 'Advanced'
  switch (control.category?.toLowerCase()) {
    case 'layout': case 'spacing': case 'size': return 'Layout'
    case 'color': case 'typography': case 'radius': case 'shadow': case 'appearance': return 'Surface'
    default: return 'Behavior'
  }
}

export function dialConfig(controls: DerivedControl[]): DialConfig {
  const groups: Record<string, DialConfig> = {}
  for (const control of controls) {
    const group = propertyGroup(control)
    const fields = groups[group] ??= {}
    fields[control.id] = controlValue(control)
  }
  return groups
}

export function hasDialControls(controls: readonly DerivedControl[], editor?: BorderEvidence) {
  return controls.length > 0 || Boolean(editor?.original || (editor?.primitives && Object.values(editor.colors ?? {}).some(Boolean)))
}
