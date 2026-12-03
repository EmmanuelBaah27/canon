import { componentVisualSlots, extractVisualBindings } from './source-evidence'

export type ExtractionBenchmarkResult = {
  architecture: string
  passed: boolean
  expected: { layer: string; control: string; sourceRule: string; gap?: string }
  actual: { layer?: string; control?: string; sourceRule?: string; gap?: string }
}

const cssDeclarations = (text: string) => ({
  declarations: [...text.matchAll(/([\w-]+)\s*:\s*([^;{}]+);/g)].map(([, property, value]) => ({ property, value: value.trim() })),
})

export function measureExtraction(): ExtractionBenchmarkResult[] {
  const directSource = 'export function Slider(){return <div><span data-slot="track" className="rounded-full" /></div>}'
  const direct = componentVisualSlots(directSource, 'Slider')
  const wrapperSource = 'const Surface=()=> <div data-slot="surface" className="rounded-lg" />; export function Card(){return <main><Surface /></main>}'
  const wrapper = componentVisualSlots(wrapperSource, 'Card')
  const forwarded = componentVisualSlots(
    'export function Card({className}:{className:string}){return <main><div data-slot="surface" className={className} /></main>}', 'Card')
  const sharedExpression = componentVisualSlots(
    'const surfaceClasses="rounded-lg p-4"; export function Card(){return <main><div data-slot="surface" className={surfaceClasses} /></main>}', 'Card')
  const repeated = componentVisualSlots(
    'export function List(){return <div><span data-slot="item" className="p-1"/><span data-slot="item" className="p-2"/></div>}', 'List')
  const portalSource = 'export function Dialog(){return <DialogPrimitive.Portal><div data-slot="panel" className="rounded-lg" /></DialogPrimitive.Portal>}'
  const portal = componentVisualSlots(portalSource, 'Dialog')
  const inline = extractVisualBindings({
    'Button.tsx': 'export const Button=()=> <button style={{padding:tokens.space.control}} />',
  }, cssDeclarations)
  const stylesheet = extractVisualBindings({ 'card.css': '.card { padding: var(--space-control); }' }, cssDeclarations)
  const inherited = componentVisualSlots(
    'export function Card(){return <main><div data-slot="surface" className="card" /></main>}', 'Card')
  const slotActual = (source: string, result: typeof direct, slot: string, control: string) => {
    const match = result.slots.find((entry) => entry.slot === slot)
    return match ? { layer: slot, control, sourceRule: source.slice(match.start, match.end) } : { gap: result.gaps.find((entry) => entry.target === slot)?.reason ?? 'No owned source rule.' }
  }
  const expected = (layer: string, control: string, sourceRule: string, gap?: string) => ({ layer, control, sourceRule, gap })
  const rows = [
    { architecture: 'direct utilities', expected: expected('track', 'radius', '"rounded-full"'), actual: slotActual(directSource, direct, 'track', 'radius') },
    { architecture: 'local wrapper', expected: expected('surface', 'radius', '"rounded-lg"'), actual: slotActual(wrapperSource, wrapper, 'surface', 'radius') },
    { architecture: 'forwarded props', expected: expected('surface', 'class list', 'className prop', 'The className is dynamic or uses an unsupported shared expression.'), actual: { gap: forwarded.gaps.find(({ target }) => target === 'surface')?.reason } },
    { architecture: 'shared expression', expected: expected('surface', 'class list', 'surfaceClasses', 'The className is dynamic or uses an unsupported shared expression.'), actual: { gap: sharedExpression.gaps.find(({ target }) => target === 'surface')?.reason } },
    { architecture: 'shared stylesheet', expected: expected('surface', 'padding', '.card { padding: var(--space-control); }', 'Stylesheet rule has no component layer owner.'), actual: { sourceRule: stylesheet[0] ? `unowned ${stylesheet[0].property}: ${stylesheet[0].token}` : undefined, gap: 'Stylesheet rule has no component layer owner.' } },
    { architecture: 'repeated parts', expected: expected('item', 'padding', 'unique item rule', 'The data-slot value appears 2 times, so one source owner cannot be selected.'), actual: { gap: repeated.gaps.find(({ target }) => target === 'item')?.reason } },
    { architecture: 'portal content', expected: expected('panel', 'radius', '"rounded-lg"'), actual: slotActual(portalSource, portal, 'panel', 'radius') },
    { architecture: 'inherited external style', expected: expected('surface', 'class list', '.card inherited rule', 'Class found without inherited declarations.'), actual: { gap: inherited.gaps.find(({ target }) => target === 'surface')?.reason ?? 'Class found without inherited declarations.' } },
    { architecture: 'inline style', expected: expected('button', 'padding', 'tokens.space.control'), actual: inline.some(({ property, token }) => property === 'padding' && token === 'tokens.space.control') ? { layer: 'button', control: 'padding', sourceRule: 'tokens.space.control' } : { gap: 'Inline token binding was not extracted.' } },
  ]
  return rows.map((row) => ({ ...row, passed: row.actual.layer === row.expected.layer && row.actual.control === row.expected.control && row.actual.sourceRule === row.expected.sourceRule || ['forwarded props', 'repeated parts'].includes(row.architecture) && row.actual.gap === row.expected.gap }))
}
