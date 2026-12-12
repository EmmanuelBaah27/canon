import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildSystem, run } from './tokens.mjs'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const system = { resolver: 'ds/system.resolver.json', template: 'ds/template.css', css: 'out/index.css', docs: 'out/TOKENS.md' }
const css = (block, prefix) => ({ 'dev.canon': { css: { block, prefix } } })

function fixture({ tokens = {}, dark = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'canon-tokens-'))
  const write = (path, value) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), typeof value === 'string' ? value : JSON.stringify(value))
  }
  write('ds/system.resolver.json', {
    version: '2025-10-01',
    sets: { foundation: { sources: [{ $ref: 'base.tokens.json' }] } },
    modifiers: { theme: { contexts: { light: [], dark: [{ $ref: 'dark.tokens.json' }] }, default: 'light' } },
    resolutionOrder: [{ $ref: '#/sets/foundation' }, { $ref: '#/modifiers/theme' }],
  })
  write('ds/base.tokens.json', {
    color: {
      primitive: {
        $type: 'color', $description: 'Palette.', $extensions: css('root', 'primitive'),
        ink: { $value: { colorSpace: 'oklch', components: [0.2, 0, 0], hex: '#171717' } },
        paper: { $value: { colorSpace: 'oklch', components: [1, 0, 0] } },
      },
      role: {
        $type: 'color', $extensions: css('theme', 'color'),
        text: { $description: 'Body text.', $value: '{color.primitive.ink}' },
        wash: {
          $description: 'Faint fill.',
          $value: { colorSpace: 'oklch', components: [0.2, 0, 0], alpha: 0.05 },
          $extensions: { 'dev.canon': { alphaOf: '{color.primitive.ink}' } },
        },
      },
    },
    radius: { $type: 'dimension', $description: 'Corners.', $extensions: css('theme-inline', 'radius'), control: { $value: { value: 8, unit: 'px' } } },
    ...tokens,
  })
  write('ds/dark.tokens.json', { color: { role: { text: { $value: '{color.primitive.paper}' } } }, ...dark })
  write('ds/template.css', '@theme inline {\n  /* @tokens theme-inline */\n}\n@theme {\n  /* @tokens theme */\n}\n:root {\n  /* @tokens root */\n}\n.dark {\n  /* @tokens dark */\n}\n')
  return { root, write, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

test('Canon tokens are valid and the generated files are current', () => {
  const result = run(repo, { check: true })
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.stale, [], 'run `pnpm lab tokens` and commit src/index.css and TOKENS.md')
})

test('generates CSS variables per block and theme, plus docs, from one source', () => {
  const { root, cleanup } = fixture()
  try {
    const { css: output, docs, errors } = buildSystem(root, system)
    assert.deepEqual(errors, [])
    assert.match(output, /@theme inline \{\n  --radius-control: 8px;\n\}/)
    assert.match(output, /--color-text: var\(--primitive-ink\);/)
    assert.match(output, /--color-wash: oklch\(from var\(--primitive-ink\) l c h \/ 0\.05\);/)
    assert.match(output, /:root \{\n  --primitive-ink: oklch\(20% 0 0\); \/\* #171717 \*\/\n  --primitive-paper: oklch\(100% 0 0\);\n\}/)
    assert.match(output, /\.dark \{\n  --color-text: var\(--primitive-paper\);\n\}/)
    assert.match(docs, /\| `color-text` \| `primitive-ink` \| `primitive-paper` \| Body text\. \|/)
  } finally { cleanup() }
})

test('editing one value updates the CSS and the docs together', () => {
  const { root, write, cleanup } = fixture()
  try {
    assert.deepEqual(run(root, { system }).errors, [])
    const base = JSON.parse(readFileSync(join(root, 'ds/base.tokens.json'), 'utf8'))
    base.radius.control.$value.value = 12
    write('ds/base.tokens.json', base)
    assert.deepEqual(run(root, { system, check: true }).stale, ['out/index.css', 'out/TOKENS.md'])
    run(root, { system })
    assert.match(readFileSync(join(root, 'out/index.css'), 'utf8'), /--radius-control: 12px;/)
    assert.match(readFileSync(join(root, 'out/TOKENS.md'), 'utf8'), /\| `radius-control` \| `12px` \|/)
    assert.equal(run(root, { system, check: true }).ok, true)
  } finally { cleanup() }
})

test('a hand edit to the generated CSS fails the check', () => {
  const { root, cleanup } = fixture()
  try {
    run(root, { system })
    writeFileSync(join(root, 'out/index.css'), readFileSync(join(root, 'out/index.css'), 'utf8').replace('8px', '10px'))
    const result = run(root, { system, check: true })
    assert.equal(result.ok, false)
    assert.deepEqual(result.stale, ['out/index.css'])
  } finally { cleanup() }
})

for (const [name, setup, message] of [
  ['a missing alias', { tokens: { spacing: { $type: 'dimension', $description: 'Gaps.', $extensions: css('theme-inline', 'spacing'), gap: { $value: '{radius.nope}' } } } }, /spacing\.gap: \{radius\.nope\} does not exist/],
  ['an alias of the wrong type', { tokens: { spacing: { $type: 'dimension', $description: 'Gaps.', $extensions: css('theme-inline', 'spacing'), gap: { $value: '{color.primitive.ink}' } } } }, /is a color, expected a dimension/],
  ['alphaOf components that drifted from the base', { tokens: { extra: { $type: 'color', $description: 'X.', $extensions: css('root', 'extra'), wash: { $value: { colorSpace: 'oklch', components: [0.5, 0, 0], alpha: 0.1 }, $extensions: { 'dev.canon': { alphaOf: '{color.primitive.ink}' } } } } } }, /components must match alphaOf/],
  ['a color role without its own description', { tokens: {} }, /color roles need their own \$description/],
  ['a theme override for a token that does not exist', { dark: { color: { role: { ghost: { $value: '{color.primitive.ink}' } } } } }, /color\.role\.ghost: overrides a token that the foundation does not define/],
  ['an alphaOf that is not an alias', { tokens: { extra: { $type: 'color', $description: 'X.', $extensions: css('root', 'extra'), wash: { $value: { colorSpace: 'oklch', components: [0.2, 0, 0], alpha: 0.1 }, $extensions: { 'dev.canon': { alphaOf: 'color.primitive.ink' } } } } } }, /alphaOf must be an alias/],
  ['a color space the generator cannot write', { tokens: { extra: { $type: 'color', $description: 'X.', $extensions: css('root', 'extra'), hue: { $value: { colorSpace: 'hsl', components: [10, 50, 50] } } } } }, /invalid color/],
  ['$extends of a group with nested groups', { tokens: { nest: { $type: 'color', $description: 'X.', $extensions: css('root', 'nest'), inner: { a: { $value: '{color.primitive.ink}' } } }, copy: { $type: 'color', $description: 'Y.', $extensions: css('root', 'copy'), $extends: '{nest}' } } }, /\$extends only supports a group of tokens/],
  ['a theme file that changes documentation', { dark: { color: { role: { text: { $value: '{color.primitive.paper}', $description: 'Other.' } } } } }, /may only set \$value and \$extensions/],
  ['a build-time token that changes per theme', { dark: { radius: { control: { $value: { value: 4, unit: 'px' } } } } }, /theme-inline tokens are inlined at build time/],
]) {
  test(`rejects ${name}`, () => {
    const { root, write, cleanup } = fixture(setup)
    try {
      if (name.startsWith('a color role')) {
        const base = JSON.parse(readFileSync(join(root, 'ds/base.tokens.json'), 'utf8'))
        delete base.color.role.text.$description
        write('ds/base.tokens.json', base)
      }
      const { errors } = buildSystem(root, system)
      assert.ok(errors.some((error) => message.test(error)), errors.join('\n'))
    } finally { cleanup() }
  })
}
