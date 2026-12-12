#!/usr/bin/env node
// Builds src/index.css and TOKENS.md from a design system's W3C Design Tokens (DTCG 2025.10) files.
//
//   pnpm lab tokens           write the generated files
//   pnpm lab tokens --check   fail when a generated file is out of date or a token is invalid
//                             (pnpm verify:design, and so pnpm build and CI, run this check too)
//
// Canon-specific data lives under $extensions["dev.canon"]:
//   css.block      where a token's variable goes: theme-inline, theme, or root (inherited from groups)
//   css.prefix     variable name prefix for a group ("" for none); names below it join with "-"
//   css.separator  joins a group's children with this instead of "-" (text styles use "--")
//   css.name       exact variable name for one token
//   alphaOf        the color is this alias at the token's alpha, written as relative oklch()
//   adjusted       the primitive was nudged from the source export
//   status         stable (default), compatibility, or deprecated
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const EXT = 'dev.canon'
const TYPES = new Set(['color', 'dimension', 'fontFamily', 'fontWeight', 'duration', 'cubicBezier', 'number', 'shadow'])
const BLOCKS = ['theme-inline', 'theme', 'root', 'dark']
// DTCG color spaces this generator can write as CSS: oklch() or color().
const COLOR_SPACES = new Set(['oklch', 'srgb', 'srgb-linear', 'display-p3', 'a98-rgb', 'prophoto-rgb', 'rec2020', 'xyz-d50', 'xyz-d65'])
const WEIGHTS = { thin: 100, hairline: 100, 'extra-light': 200, 'ultra-light': 200, light: 300, normal: 400, regular: 400, book: 400, medium: 500, 'semi-bold': 600, 'demi-bold': 600, bold: 700, 'extra-bold': 800, 'ultra-bold': 800, black: 900, heavy: 900, 'extra-black': 950, 'ultra-black': 950 }

export const canonSystem = {
  resolver: 'design-systems/canon/canon.resolver.json',
  template: 'design-systems/canon/index.template.css',
  css: 'src/index.css',
  docs: 'design-systems/canon/TOKENS.md',
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const aliasOf = (value) => typeof value === 'string' && /^\{[^{}]+\}$/.test(value) ? value.slice(1, -1) : undefined

function mergeTree(target, source, errors, path = []) {
  for (const [key, value] of Object.entries(source)) {
    const here = [...path, key]
    if (key.startsWith('$') || !isObject(value) || !isObject(target[key])) {
      if (!key.startsWith('$') && key in target) errors.push(`${here.join('.')}: defined in more than one foundation file`)
      target[key] = structuredClone(value)
    } else if ('$value' in value || '$value' in target[key]) errors.push(`${here.join('.')}: defined in more than one foundation file`)
    else mergeTree(target[key], value, errors, here)
  }
  return target
}

// Applies a modifier source: a token present in both keeps its documentation and takes the new value.
function overrideTree(target, source, path, errors) {
  for (const [key, value] of Object.entries(source)) {
    const here = [...path, key]
    if (key.startsWith('$')) { errors.push(`${here.join('.')}: a theme file may only override token values`); continue }
    const current = target[key]
    if (!isObject(value)) { errors.push(`${here.join('.')}: expected a token or group`); continue }
    if (!isObject(current)) { errors.push(`${here.join('.')}: overrides a token that the foundation does not define`); continue }
    if ('$value' in value) {
      if (!('$value' in current)) { errors.push(`${here.join('.')}: overrides a group with a token`); continue }
      const extra = Object.keys(value).filter((field) => !['$value', '$extensions'].includes(field))
      if (extra.length) errors.push(`${here.join('.')}: a theme file may only set $value and $extensions, not ${extra.join(', ')}`)
      const extKeys = Object.keys(value.$extensions?.[EXT] ?? {}).filter((field) => field !== 'alphaOf')
      if (extKeys.length) errors.push(`${here.join('.')}: a theme file may only set dev.canon.alphaOf, not ${extKeys.join(', ')}`)
      current.$value = structuredClone(value.$value)
      const ext = value.$extensions?.[EXT]
      const base = current.$extensions?.[EXT]
      if (base?.alphaOf && !ext?.alphaOf) delete base.alphaOf
      if (ext) current.$extensions = { ...current.$extensions, [EXT]: { ...base, ...ext } }
    } else overrideTree(current, value, here, errors)
  }
}

function readJson(root, file, errors) {
  try { return JSON.parse(readFileSync(resolve(root, file), 'utf8')) }
  catch (error) { errors.push(`${file}: ${error.message}`); return {} }
}

function loadSources(root, base, sources, errors) {
  return (sources ?? []).map((source) => {
    if (typeof source?.$ref !== 'string') return isObject(source) ? source : {}
    return readJson(root, relative(root, resolve(dirname(resolve(root, base)), source.$ref)), errors)
  })
}

// Resolves the foundation and each theme context into token trees.
export function resolveSystem(root, system = canonSystem) {
  const errors = []
  const resolver = readJson(root, system.resolver, errors)
  const themes = Object.keys(resolver.modifiers?.theme?.contexts ?? { light: [] })
  const order = resolver.resolutionOrder ?? []
  const contexts = {}
  for (const theme of themes) {
    const tree = {}
    for (const step of order) {
      const [, kind, name] = String(step.$ref ?? '').match(/^#\/(sets|modifiers)\/(.+)$/) ?? []
      if (kind === 'sets') for (const source of loadSources(root, system.resolver, resolver.sets?.[name]?.sources, errors)) mergeTree(tree, source, errors)
      else if (kind === 'modifiers') {
        for (const source of loadSources(root, system.resolver, resolver.modifiers?.[name]?.contexts?.[theme], errors)) overrideTree(tree, source, [], errors)
      } else errors.push(`${system.resolver}: unknown resolutionOrder entry ${JSON.stringify(step)}`)
    }
    contexts[theme] = tree
  }
  const defaultTheme = resolver.modifiers?.theme?.default ?? themes[0]
  if (!(defaultTheme in contexts)) {
    errors.push(`${system.resolver}: default theme ${defaultTheme} is not one of ${themes.join(', ')}`)
    return { resolver, contexts: { [defaultTheme]: {} }, defaultTheme, errors }
  }
  return { resolver, contexts, defaultTheme, errors }
}

function cssName(path, groups, own) {
  if (own?.name) return own.name
  // groups[i] is the group that holds path[i].
  let start = 0
  let prefix = ''
  for (let i = 0; i < groups.length; i++) if (groups[i].css?.prefix !== undefined) { start = i; prefix = groups[i].css.prefix }
  let name = prefix
  for (let i = start; i < path.length; i++) {
    if (path[i] === '$root') continue
    const separator = i === start ? '-' : groups[i].css?.separator ?? '-'
    name = name ? name + separator + path[i] : path[i]
  }
  return '--' + name
}

// Flattens a token tree. Groups pass $type, $deprecated and css settings down; $extends copies a group as aliases.
export function flatten(tree, errors = []) {
  const tokens = new Map()
  const visit = (node, path, groups, inherited) => {
    if ('$value' in node) {
      const own = node.$extensions?.[EXT] ?? {}
      const css = { ...inherited.css, ...own.css }
      tokens.set(path.join('.'), {
        path,
        type: node.$type ?? inherited.type,
        value: node.$value,
        description: node.$description,
        groupDescription: inherited.description,
        deprecated: node.$deprecated ?? inherited.deprecated,
        ext: own,
        block: css.block,
        name: cssName(path, groups, own.css),
      })
      return
    }
    const ext = node.$extensions?.[EXT] ?? {}
    const group = { css: ext.css ?? {}, node }
    const next = {
      type: node.$type ?? inherited.type,
      deprecated: node.$deprecated ?? inherited.deprecated,
      description: node.$description ?? inherited.description,
      css: { ...inherited.css, ...(ext.css?.block ? { block: ext.css.block } : {}) },
    }
    let children = Object.entries(node).filter(([key]) => !key.startsWith('$') || key === '$root')
    const extended = aliasOf(node.$extends)
    if (extended) {
      const target = extended.split('.').reduce((at, key) => at?.[key], tree)
      if (!isObject(target) || '$value' in target) errors.push(`${path.join('.')}: $extends ${node.$extends} is not a group`)
      else if (extended === path.join('.') || extended.startsWith(path.join('.') + '.') || path.join('.').startsWith(extended + '.')) errors.push(`${path.join('.')}: $extends cannot point at itself or an enclosing group`)
      else if (target.$extends || Object.entries(target).some(([key, child]) => !key.startsWith('$') && isObject(child) && !('$value' in child))) {
        errors.push(`${path.join('.')}: $extends only supports a group of tokens, without nested groups or a further $extends`)
      } else {
        const own = new Set(children.map(([key]) => key))
        const copies = Object.keys(target).filter((key) => (!key.startsWith('$') || key === '$root') && !own.has(key))
          .map((key) => [key, '$value' in target[key] ? { $value: `{${extended}.${key}}` } : { $extends: `{${extended}.${key}}` }])
        children = [...copies, ...children]
      }
    }
    for (const [key, child] of children) {
      if (!isObject(child)) { errors.push(`${[...path, key].join('.')}: expected a token or group`); continue }
      if (key !== '$root' && /[{}.]/.test(key)) errors.push(`${[...path, key].join('.')}: names may not contain {, } or .`)
      visit(child, [...path, key], [...groups, group], next)
    }
  }
  visit(tree, [], [], { css: {} })
  return tokens
}

function resolveAlias(tokens, path, seen = []) {
  const token = tokens.get(path)
  if (!token) return { error: `{${path}} does not exist` }
  if (seen.includes(path)) return { error: `alias cycle through ${[...seen, path].join(' -> ')}` }
  const next = aliasOf(token.value)
  return next ? resolveAlias(tokens, next, [...seen, path]) : { token }
}

const trim = (number) => String(Number(number.toFixed(6)))

function colorCss(value) {
  const [a, b, c] = value.components.map((part) => part === 'none' ? 'none' : part)
  const alpha = value.alpha === undefined || value.alpha === 1 ? '' : ` / ${trim(value.alpha)}`
  switch (value.colorSpace) {
    case 'oklch': return `oklch(${a === 'none' ? a : trim(a * 100) + '%'} ${b === 'none' ? b : trim(b)} ${c === 'none' ? c : trim(c)}${alpha})`
    case 'srgb': return `color(srgb ${[a, b, c].map((part) => part === 'none' ? part : trim(part)).join(' ')}${alpha})`
    default: return `color(${value.colorSpace} ${[a, b, c].map((part) => part === 'none' ? part : trim(part)).join(' ')}${alpha})`
  }
}

const dimensionCss = (value) => `${trim(value.value)}${value.unit}`

function validColor(value) {
  return isObject(value) && COLOR_SPACES.has(value.colorSpace) && Array.isArray(value.components) && value.components.length === 3
    && value.components.every((part) => part === 'none' || typeof part === 'number')
    && (value.alpha === undefined || (typeof value.alpha === 'number' && value.alpha >= 0 && value.alpha <= 1))
    && (value.hex === undefined || /^#[0-9a-f]{6}$/i.test(value.hex))
    && (value.colorSpace !== 'oklch' || ((value.components[0] === 'none' || (value.components[0] >= 0 && value.components[0] <= 1)) && (value.components[2] === 'none' || (value.components[2] >= 0 && value.components[2] < 360))))
}
const validDimension = (value) => isObject(value) && typeof value.value === 'number' && ['px', 'rem'].includes(value.unit)

// Writes one token's value as CSS, checking it against its type as it goes.
function valueCss(tokens, token, value, type, where, errors) {
  const alias = aliasOf(value)
  if (token?.ext?.alphaOf !== undefined && value === token.value) {
    if (!aliasOf(token.ext.alphaOf)) errors.push(`${where}: alphaOf must be an alias such as {color.primitive.neutral.900}`)
    if (alias || type !== 'color') errors.push(`${where}: alphaOf needs a color $value with alpha, not an alias`)
  }
  if (alias) {
    const { token: target, error } = resolveAlias(tokens, alias)
    if (error) { errors.push(`${where}: ${error}`); return 'initial' }
    if (target.type !== type) errors.push(`${where}: {${alias}} is a ${target.type}, expected a ${type}`)
    return `var(${tokens.get(alias).name})`
  }
  switch (type) {
    case 'color': {
      if (!validColor(value)) { errors.push(`${where}: invalid color ${JSON.stringify(value)}`); return 'initial' }
      const base = aliasOf(token?.ext?.alphaOf)
      if (token && base && value === token.value) {
        const { token: target, error } = resolveAlias(tokens, base)
        if (error) { errors.push(`${where}: alphaOf ${error}`); return 'initial' }
        if (target.type !== 'color' || JSON.stringify(target.value.components) !== JSON.stringify(value.components) || target.value.colorSpace !== value.colorSpace) {
          errors.push(`${where}: components must match alphaOf {${base}} (${JSON.stringify(target.value.components)})`)
        }
        return `oklch(from var(${tokens.get(base).name}) l c h / ${trim(value.alpha ?? 1)})`
      }
      return colorCss(value)
    }
    case 'dimension':
      if (!validDimension(value)) { errors.push(`${where}: invalid dimension ${JSON.stringify(value)}`); return 'initial' }
      return dimensionCss(value)
    case 'duration':
      if (!isObject(value) || typeof value.value !== 'number' || !['ms', 's'].includes(value.unit)) { errors.push(`${where}: invalid duration`); return 'initial' }
      return dimensionCss(value)
    case 'number':
      if (typeof value !== 'number') { errors.push(`${where}: invalid number`); return 'initial' }
      return trim(value)
    case 'fontWeight': {
      const weight = typeof value === 'string' ? WEIGHTS[value] : value
      if (typeof weight !== 'number' || weight < 1 || weight > 1000) { errors.push(`${where}: invalid fontWeight`); return 'initial' }
      return String(weight)
    }
    case 'fontFamily': {
      const names = typeof value === 'string' ? [value] : value
      if (!Array.isArray(names) || !names.length || names.some((name) => typeof name !== 'string')) { errors.push(`${where}: invalid fontFamily`); return 'initial' }
      return names.map((name) => /^[a-z-]+$/.test(name) ? name : JSON.stringify(name)).join(', ')
    }
    case 'cubicBezier':
      if (!Array.isArray(value) || value.length !== 4 || value.some((part) => typeof part !== 'number') || value[0] < 0 || value[0] > 1 || value[2] < 0 || value[2] > 1) {
        errors.push(`${where}: invalid cubicBezier`); return 'initial'
      }
      return `cubic-bezier(${value.map(trim).join(', ')})`
    case 'shadow': {
      const layers = Array.isArray(value) ? value : [value]
      return layers.map((layer, index) => {
        if (aliasOf(layer)) return valueCss(tokens, undefined, layer, 'shadow', `${where}[${index}]`, errors)
        if (!isObject(layer)) { errors.push(`${where}[${index}]: invalid shadow layer`); return 'none' }
        const parts = ['offsetX', 'offsetY', 'blur', 'spread'].map((key) => valueCss(tokens, undefined, layer[key], 'dimension', `${where}[${index}].${key}`, errors))
        const color = valueCss(tokens, undefined, layer.color, 'color', `${where}[${index}].color`, errors)
        if (layer.inset !== undefined && typeof layer.inset !== 'boolean') errors.push(`${where}[${index}].inset: must be true or false`)
        return `${layer.inset === true ? 'inset ' : ''}${parts.join(' ')} ${color}`
      }).join(', ')
    }
    default:
      errors.push(`${where}: unsupported type ${type}`)
      return 'initial'
  }
}

const ownDocs = (token) => token.description ?? token.groupDescription

// Builds the generated files in memory. Nothing is written.
export function buildSystem(root, system = canonSystem) {
  const { contexts, defaultTheme, errors } = resolveSystem(root, system)
  const themes = Object.keys(contexts)
  const flat = Object.fromEntries(themes.map((theme) => [theme, flatten(contexts[theme], errors)]))
  const base = flat[defaultTheme]
  const blocks = Object.fromEntries(BLOCKS.map((block) => [block, []]))
  const rows = []
  const names = new Map()
  for (const [path, token] of base) {
    if (!TYPES.has(token.type)) { errors.push(`${path}: ${token.type ? `unsupported $type ${token.type}` : 'has no $type'}`); continue }
    if (!BLOCKS.slice(0, 3).includes(token.block)) { errors.push(`${path}: no css.block`); continue }
    if (names.has(token.name)) errors.push(`${path}: ${token.name} is also used by ${names.get(token.name)}`)
    names.set(token.name, path)
    if (!ownDocs(token)) errors.push(`${path}: needs a $description on the token or its group`)
    if (path.startsWith('color.role.') && !token.description) errors.push(`${path}: color roles need their own $description`)
    const status = token.ext.status
    if (status && !['stable', 'compatibility', 'deprecated'].includes(status)) errors.push(`${path}: unknown status ${status}`)
    const values = {}
    for (const theme of themes) {
      const themed = flat[theme].get(path)
      values[theme] = valueCss(flat[theme], themed, themed.value, token.type, theme === defaultTheme ? path : `${path} (${theme})`, errors)
    }
    const hex = token.type === 'color' && isObject(token.value) && token.value.hex
    const notes = [hex && hex.toUpperCase(), token.ext.adjusted && '(adjusted)'].filter(Boolean).join(' ')
    blocks[token.block].push(`  ${token.name}: ${values[defaultTheme]};${notes ? ` /* ${notes} */` : ''}`)
    for (const theme of themes) {
      if (theme === defaultTheme || values[theme] === values[defaultTheme]) continue
      if (token.block === 'theme-inline') errors.push(`${path}: theme-inline tokens are inlined at build time and cannot change per theme`)
      if (theme === 'dark') blocks.dark.push(`  ${token.name}: ${values[theme]};`)
      else errors.push(`${path}: no CSS block for theme ${theme}`)
    }
    rows.push({ path, token, values })
  }
  for (const theme of themes) for (const path of flat[theme].keys()) if (!base.has(path)) errors.push(`${path}: only exists in the ${theme} theme`)

  let css = ''
  const templatePath = resolve(root, system.template)
  if (!existsSync(templatePath)) errors.push(`${system.template} is missing`)
  else {
    const template = readFileSync(templatePath, 'utf8').replace(/\r\n/g, '\n')
    const used = new Set()
    css = template.replace(/^[ \t]*\/\* @tokens ([\w-]+) \*\/\n/gm, (line, block) => {
      if (!(block in blocks)) { errors.push(`${system.template}: unknown placeholder ${block}`); return line }
      used.add(block)
      return blocks[block].length ? blocks[block].join('\n') + '\n' : ''
    })
    for (const block of BLOCKS) if (blocks[block].length && !used.has(block)) errors.push(`${system.template}: needs a /* @tokens ${block} */ placeholder`)
    css = `/* Generated by \`pnpm lab tokens\` from ${relative(root, resolve(root, system.resolver))} and ${system.template}. Edit those, not this file. */\n` + css
  }
  return { css, docs: tokenDocs(rows, themes, defaultTheme, contexts[defaultTheme]), errors: [...new Set(errors)] }
}

function tokenDocs(rows, themes, defaultTheme, tree) {
  const cell = (text) => String(text ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')
  const show = (value) => value.replace(/var\(--([\w-]+)\)/g, '$1')
  const lines = [
    '# Canon tokens',
    '',
    '<!-- Generated by `pnpm lab tokens` from the files in tokens/. Edit those, not this page. -->',
    '',
    'Every value on this page comes from the token files next to it, in the [W3C Design Tokens format](https://www.designtokens.org/). Edit a token there and run `pnpm lab tokens`: `src/index.css` and this page update together.',
    '',
  ]
  const sections = new Map()
  for (const row of rows) {
    const depth = row.path.startsWith('color.') ? 2 : 1
    const key = row.path.split('.').slice(0, depth).join('.')
    if (!sections.has(key)) sections.set(key, [])
    sections.get(key).push(row)
  }
  const group = (path) => path.split('.').reduce((at, key) => at?.[key], tree)
  for (const [key, list] of sections) {
    const node = group(key)
    lines.push(`## ${node?.$extensions?.[EXT]?.title ?? key.split('.').map((part) => part[0].toUpperCase() + part.slice(1)).join(' ')}`, '')
    if (node?.$description) lines.push(node.$description, '')
    if (key === 'color.primitive') {
      lines.push('| Token | OKLCH | Hex | Note |', '| --- | --- | --- | --- |')
      for (const row of list) lines.push(`| \`${row.token.name.slice(2)}\` | \`${row.values[defaultTheme]}\` | ${row.token.value.hex ? `\`${row.token.value.hex.toUpperCase()}\`` : ''} | ${row.token.ext.adjusted ? 'Adjusted' : ''} |`)
      lines.push('')
      continue
    }
    if (key === 'text') {
      const styles = list.filter((row) => row.path.split('.').length === 3)
      const plain = list.filter((row) => row.path.split('.').length === 2)
      lines.push('| Style | Size | Line height | Weight | Letter spacing | Use |', '| --- | --- | --- | --- | --- | --- |')
      for (const style of [...new Set(styles.map((row) => row.path.split('.')[1]))]) {
        const part = (name) => styles.find((row) => row.path === `text.${style}.${name}`)?.values[defaultTheme] ?? ''
        lines.push(`| \`text-${style}\` | ${part('$root')} | ${part('line-height')} | ${part('font-weight')} | ${part('letter-spacing')} | ${cell(node[style]?.$description ?? '')} |`)
      }
      for (const row of plain) lines.push(`| \`${row.token.name.slice(2)}\` | ${row.values[defaultTheme]} | | | | ${cell(row.token.description ?? '')} |`)
      lines.push('')
      continue
    }
    if (key === 'color.palette') {
      const families = new Map()
      for (const row of list) {
        const parts = row.path.split('.')
        const target = show(row.values[defaultTheme])
        if (parts.length === 3) families.set(parts[2], target)
        else if (!families.has(parts[2])) families.set(parts[2], target.replace(/-[^-]+$/, '-*'))
      }
      lines.push('| Utility family | Points at |', '| --- | --- |')
      for (const [family, target] of families) lines.push(`| \`${family}${target.endsWith('-*') ? '-*' : ''}\` | \`${target}\` |`)
      lines.push('')
      continue
    }
    const themed = themes.length > 1 && list.some((row) => themes.some((theme) => row.values[theme] !== row.values[defaultTheme]))
    lines.push(themed ? `| Token | ${themes.map((theme) => theme[0].toUpperCase() + theme.slice(1)).join(' | ')} | Use |` : '| Token | Value | Use |')
    lines.push(`| --- | ${themes.slice(0, themed ? themes.length : 1).map(() => '---').join(' | ')} | --- |`)
    for (const row of list) {
      const status = row.token.ext.status && row.token.ext.status !== 'stable' ? ` _(${row.token.ext.status})_` : ''
      const deprecated = row.token.deprecated ? ` _(deprecated${typeof row.token.deprecated === 'string' ? `: ${row.token.deprecated}` : ''})_` : ''
      const values = (themed ? themes : [defaultTheme]).map((theme) => `\`${cell(show(row.values[theme]))}\``)
      lines.push(`| \`${row.token.name.slice(2)}\` | ${values.join(' | ')} | ${cell(row.token.description ?? '')}${status}${deprecated} |`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

export function run(root, { check = false, system = canonSystem } = {}) {
  const { css, docs, errors } = buildSystem(root, system)
  if (errors.length) return { ok: false, errors, stale: [] }
  const outputs = [[system.css, css], [system.docs, docs]]
  const current = (file) => readFileSync(resolve(root, file), 'utf8').replace(/\r\n/g, '\n')
  const stale = outputs.filter(([file, text]) => !existsSync(resolve(root, file)) || current(file) !== text).map(([file]) => file)
  if (!check) {
    for (const [file, text] of outputs) {
      if (!stale.includes(file)) continue
      mkdirSync(dirname(resolve(root, file)), { recursive: true })
      writeFileSync(resolve(root, file), text)
    }
  }
  return { ok: !check || stale.length === 0, errors, stale }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check')
  const json = process.argv.includes('--json')
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const result = run(root, { check })
  if (json) console.log(JSON.stringify(result, null, 2))
  else if (result.errors.length) console.error(`Token errors:\n${result.errors.map((error) => `  - ${error}`).join('\n')}`)
  else if (check && result.stale.length) console.error(`Out of date: ${result.stale.join(', ')}. Run \`pnpm lab tokens\` and commit the result. Edit design-systems/canon, not the generated files.`)
  else console.log(check ? 'Tokens and generated files are in step.' : result.stale.length ? `Wrote ${result.stale.join(', ')}.` : 'Generated files were already up to date.')
  process.exitCode = result.ok ? 0 : 1
}
