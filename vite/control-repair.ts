import { visualControls } from '../src/canon/visual-source.ts'
import { applySpans, maskVisualRanges } from './source-approval.ts'

type Conditions = NonNullable<Parameters<typeof visualControls>[2]>
type Range = { start: number; end: number }
type SourceEvidence = {
  componentBodyRange(source: string, exportName: string): Range | undefined
  componentVisualSlots(source: string, exportName: string): { slots: (Range & { slot: string })[]; excluded: Range[] }
}

export type ControlRepairRequest = {
  exportName: string
  slot?: string
  property: string
  conditions: Conditions
  before: string
  after: string
}

function ownedSource(evidence: SourceEvidence, source: string, { exportName, slot }: ControlRepairRequest) {
  const ownership = evidence.componentVisualSlots(source, exportName)
  const range = slot ? ownership.slots.find(entry => entry.slot === slot) : evidence.componentBodyRange(source, exportName)
  if (!range) throw new Error('Canon cannot identify one editable source location for this layer.')
  const scoped = slot ? source : maskVisualRanges(source, ownership.excluded)
  return { range, text: scoped.slice(range.start, range.end) }
}

export function verifyControlRepair(evidence: SourceEvidence, source: string, theme: string, request: ControlRepairRequest) {
  const { before, after, property, conditions } = request
  if (!/^[\w-]+(?::[\w-]+)*$/.test(before) || !/^[\w-]+(?::[\w-]+)*$/.test(after) || before === after) {
    throw new Error('Replace one exact class value to repair this control.')
  }
  const original = ownedSource(evidence, source, request)
  if (visualControls(original.text, theme, conditions).some(control => control.label === property)) {
    throw new Error('This control is already available in the active configuration.')
  }
  const escape = (value: string) => value.replace(/[.*+?^$${}()|[\]\\]/g, '\\$&')
  const literals = [...original.text.matchAll(/(["'])([^"'\n]*)\1/g)]
  const matches = literals.flatMap(literal =>
    [...literal[2].matchAll(new RegExp(`(?<!\\S)${escape(before)}(?!\\S)`, 'g'))].map(match =>
      original.range.start + literal.index + 1 + match.index))
  if (matches.length !== 1) throw new Error('The repair must match one class value in this layer.')
  const span = { offset: matches[0], before, after }
  const edited = applySpans(source, [span])
  const repaired = ownedSource(evidence, edited, request)
  const control = visualControls(repaired.text, theme, conditions).find(entry =>
    entry.label === property && entry.original === after && entry.id === `${span.offset - repaired.range.start}:${after}`)
  if (!control) throw new Error('The proposed change did not restore the requested control in this configuration.')
  return { edited, span, control }
}
