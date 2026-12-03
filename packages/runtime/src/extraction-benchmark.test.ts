import { expect, test } from 'vitest'
import { measureExtraction } from './extraction-benchmark'

test('measures extraction across the fixed architecture set', () => {
  const results = measureExtraction()
  expect(results.map(({ architecture }) => architecture)).toEqual([
    'direct utilities', 'local wrapper', 'forwarded props', 'shared expression', 'shared stylesheet',
    'repeated parts', 'portal content', 'inherited external style', 'inline style',
  ])
  for (const result of results) {
    expect(result.expected.layer).toBeTruthy()
    expect(result.expected.control).toBeTruthy()
    expect(result.expected.sourceRule).toBeTruthy()
    expect(result.actual.layer || result.actual.gap).toBeTruthy()
    if (result.expected.gap) expect(result.actual.gap).toBe(result.expected.gap)
  }
  expect(results.filter(({ passed }) => passed)).toHaveLength(6)
  expect(results.filter(({ passed }) => !passed).map(({ architecture }) => architecture))
    .toEqual(['shared expression', 'shared stylesheet', 'inherited external style'])
})
