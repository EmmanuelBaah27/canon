import { expect, it } from 'vitest'
import { colorPreview, sourceColorOpacity, type BorderEvidence, type ColorProperty } from './color-trial'

const editor: BorderEvidence = {
  original: 'border-primary/40',
  choices: [],
  colors: { Background: 'primary/25', Text: 'primary', Icon: 'primary' },
  primitives: { 'blue-500': '#2488ff' },
  themeColors: { primary: '#555555' },
}

it.each<ColorProperty>(['Border', 'Background', 'Text', 'Icon'])('keeps shade and opacity independent for %s', (property) => {
  const opacity = `try${property}Opacity`
  const shade = `try${property}Color`
  expect(colorPreview(editor, { [shade]: 'blue-500', [opacity]: 12.5 }, property))
    .toBe('color-mix(in oklab, #2488ff 12.5%, transparent)')
  expect(colorPreview(editor, { [opacity]: 0 }, property))
    .toBe('color-mix(in oklab, #555555 0%, transparent)')
  expect(colorPreview(editor, {}, property)).toBeUndefined()
})

it('reads source opacity and preserves it when only the shade changes', () => {
  expect(sourceColorOpacity('primary/[12.5%]')).toBe(12.5)
  expect(colorPreview(editor, { tryBackgroundColor: 'blue-500' }, 'Background'))
    .toBe('color-mix(in oklab, #2488ff 25%, transparent)')
})
