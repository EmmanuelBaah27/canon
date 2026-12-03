import { expect, test } from 'vitest'
import { colorOpacity, sameColorValues, withColorOpacity } from './style-color-values'

test('shares matching resolved colors regardless of order', () => {
  expect(sameColorValues(['#111', '#eee'], ['#eee', '#111'])).toBe(true)
})

test('keeps different and missing theme values separate', () => {
  expect(sameColorValues(['#111'], ['#eee'])).toBe(false)
  expect(sameColorValues(['#111'], [])).toBe(false)
  expect(sameColorValues([], [])).toBe(false)
})

test('reads opacity and changes it without replacing the shade', () => {
  const border = 'oklch(from var(--primitive-neutral-900) l c h / 0.075)'
  expect(colorOpacity(border)).toBe(7.5)
  expect(colorOpacity('oklch(from #fff l c h / 9%)')).toBe(9)
  expect(colorOpacity('var(--primitive-white)')).toBeUndefined()
  expect(withColorOpacity(border, '7.5')).toBe(border)
  expect(withColorOpacity(border, '12.5')).toBe('oklch(from var(--primitive-neutral-900) l c h / 12.5%)')
  expect(withColorOpacity(border, '101')).toBe('')
})
