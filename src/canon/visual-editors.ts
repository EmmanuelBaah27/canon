import type { DerivedControl } from '../../packages/runtime/src/control-derivation.ts'

import { borderVisibleByDefault } from './visual-source'

export type ColorEditor = 'Background' | 'Text' | 'Icon'
export type BorderEvidence = { original?: string; enabledColor?: string; themeColors?: Record<string, string>; choices: string[]; width?: number; primitives?: Record<string, string>; colors?: Partial<Record<ColorEditor, string>> }
const borderWidths = ['1', '2', '4', '8']

export { borderProposalName } from './semantic-token-name'

export { borderVisibleByDefault } from './visual-source'

export function borderControls(border: BorderEvidence): DerivedControl[] {
  const controls: DerivedControl[] = [
    { id: 'borderVisible', label: 'Border Visible', control: 'switch', section: 'properties', structural: false, defaultValue: borderVisibleByDefault(border.original) },
  ]
  if (border.width !== undefined) controls.push({
    id: 'borderWidth', label: 'Border Width', control: 'select', section: 'properties', structural: false,
    options: [...new Set([String(border.width), ...borderWidths])], defaultValue: String(border.width),
  })
  if (!border.primitives) controls.push({
    id: 'borderColor', label: 'Border Color', control: 'select', section: 'properties', structural: false,
    options: border.choices.map((choice) => choice.slice('border-'.length)), defaultValue: border.original?.slice('border-'.length),
  })
  return controls
}

export function borderWidthOverride(border: BorderEvidence, values: Record<string, unknown>) {
  if (values.borderVisible === false || border.width === undefined) return
  const width = values.borderWidth
  return typeof width === 'string' && borderWidths.includes(width) && Number(width) !== border.width
    ? Number(width) : undefined
}

export function borderClass(border: BorderEvidence, values: Record<string, unknown>) {
  if (values.borderVisible === false) return 'border-0'
  if (border.primitives) return undefined
  const selected = typeof values.borderColor === 'string' ? `border-${values.borderColor}` : ''
  return selected !== border.original && border.choices.includes(selected) ? selected : undefined
}

export function primitiveBorderTrial(border: BorderEvidence, value: unknown) {
  if (typeof value !== 'string' || !border.primitives || !Object.hasOwn(border.primitives, value)) return
  return { primitive: value, value: border.primitives[value] }
}

export function borderColorOverride(border: BorderEvidence, values: Record<string, unknown>) {
  if (!(values.borderVisible ?? borderVisibleByDefault(border.original))) return
  return primitiveBorderTrial(border, values.tryBorderColor)?.value
    ?? (values.borderVisible === true && !borderVisibleByDefault(border.original) ? 'currentColor' : undefined)
}
