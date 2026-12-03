import { expect, it } from 'vitest'
import { importedColorPalette, importedSemanticColors } from './visual-source'

it('discovers custom semantic colors from the stylesheet for each theme', () => {
  const css = `
    :root { --primitive-ink: #123456; }
    @theme {
      --color-canvas: var(--primitive-ink);
      --color-brand-edge: oklch(from var(--primitive-ink) l c h / 0.2);
      --color-blue-500: #456789;
      --color-missing: var(--undefined);
    }
    .dark { --color-canvas: #abcdef; }
  `

  expect(importedSemanticColors(css)).toEqual({
    canvas: '#123456',
    'brand-edge': 'oklch(from #123456 l c h / 0.2)',
  })
  expect(importedSemanticColors(css, true).canvas).toBe('#abcdef')
})

it('includes declared primitives with no utility alias and keeps their theme values', () => {
  const css = `
    :root {
      --primitive-blue-500: rgb(10 20 30);
      --primitive-purple-700: hsl(270 60% 45%);
      --primitive-paper: #fff;
    }
    @theme inline { --color-blue-500: var(--primitive-blue-500); }
    .dark { --primitive-purple-700: #c4b5fd; }
  `
  expect(importedColorPalette(css)).toEqual({
    'blue-500': 'rgb(10 20 30)',
    'primitive-purple-700': 'hsl(270 60% 45%)',
    'primitive-paper': '#fff',
  })
  expect(importedColorPalette(css, true)['primitive-purple-700']).toBe('#c4b5fd')
})
