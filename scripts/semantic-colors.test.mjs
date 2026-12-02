import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('Canon semantic colors use an approved primitive in each theme', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  const primitives = new Set([...css.matchAll(/^\s*(--primitive-[\w-]+):/gm)].map(([, name]) => name))
  const invalid = [...css.matchAll(/^\s*(--color-[\w-]+):\s*([^;]+);/gm)]
    .filter(([, , value]) => {
      const reference = value.match(/^var\((--primitive-[\w-]+)\)$|^oklch\(from var\((--primitive-[\w-]+)\) l c h \/ [\d.]+\)$/)
      return !reference || !primitives.has(reference[1] ?? reference[2])
    })
    .map(([, name, value]) => `${name}: ${value}`)
  assert.deepEqual(invalid, [])
})
