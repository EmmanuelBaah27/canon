import { expect, test } from 'vitest'
import { verifyControlRepair } from '../../../vite/control-repair'
import * as evidence from './source-evidence'

const source = 'export function Card() { return <div><span data-slot="field" className="rounded-custom" /><span data-slot="other" className="rounded-custom" /></div> }'
const theme = '@theme { --radius-sm: 4px; }'
const request = { exportName: 'Card', slot: 'field', property: 'Radius', conditions: {}, before: 'rounded-custom', after: 'rounded-sm' }

test('restores the requested control with an exact edit confined to the requested slot', () => {
  const repair = verifyControlRepair(evidence, source, theme, request)
  expect(repair.control.original).toBe('rounded-sm')
  expect(repair.edited).toBe(source.replace('rounded-custom', 'rounded-sm'))
  expect(source.slice(repair.span.offset, repair.span.offset + repair.span.before.length)).toBe('rounded-custom')
})

test('refuses a wrong property, unknown token, or choice hidden by the active state', () => {
  expect(() => verifyControlRepair(evidence, source, theme, { ...request, property: 'Padding' })).toThrow(/did not restore/)
  expect(() => verifyControlRepair(evidence, source, theme, { ...request, after: 'rounded-invented' })).toThrow(/did not restore/)
  expect(() => verifyControlRepair(evidence, source, theme, { ...request, conditions: { state: 'hover' } })).toThrow(/did not restore/)
})
