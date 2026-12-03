export const draftPath = 'src/drafts/visual-value-controls/visual-value-controls.tsx'
export const paths = {
  Button: 'src/components/ui/button.tsx',
  Input: 'src/components/ui/input.tsx',
  Card: draftPath,
} as const

export type Layer = keyof typeof paths
export type Edits = Record<string, string>

export function variantBranches(source: string, axis: 'variant' | 'size') {
  const block = new RegExp(`\\b${axis}:\\s*\\{([^{}]*)\\}`).exec(source)
  if (!block) return []
  const start = block.index + block[0].indexOf('{') + 1
  return [...block[1].matchAll(/(?:^|,)\s*(?:["']([\w-]+)["']|([\w-]+)):\s*(["'])([^\n]*?)\3/g)].map((match) => ({
    name: match[1] ?? match[2],
    start: start + match.index + match[0].length - match[4].length - 1,
    length: match[4].length,
  }))
}

export function discover(source: string, css: string) {
  const theme = [...css.matchAll(/@theme[^{}]*\{([^}]+)\}/g)].map((match) => match[1]).join('\n')
  const tokens = (kind: string) => [...new Set([...theme.matchAll(new RegExp(`--${kind}-([\\w-]+)\\s*:`, 'g'))].map((match) => match[1]))]
  const spacing = ['0', '0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4', '6', '8']
  const types = ['xs', 'sm', 'base', ...tokens('text')]
  const colors = tokens('color')
  const weights = [...new Set([...tokens('font-weight'), ...(css.includes('tailwindcss') ? ['normal', 'medium', 'semibold', 'bold'] : [])])]
  const durations = [...new Set([...tokens('transition-duration'), ...(css.includes('tailwindcss') ? ['75', '100', '150', '200', '300', '500'] : [])])]
  const shadows = tokens('shadow')
  const radii = [...tokens('radius'), ...(css.includes('tailwindcss') ? ['full'] : [])]
  const slots = []
  const variants = variantBranches(source, 'variant')
  const sizes = variantBranches(source, 'size')
  const literals = [...source.matchAll(/(["'])([^\n]*?)\1/g)]
  const classWords = literals.flatMap((literal) => literal[2].split(/\s+/))
  const borderWidth = classWords.includes('border') ? 1
    : classWords.map((word) => /^border-([1-9]\d*)$/.exec(word)?.[1]).find(Boolean)
  const hasBorder = borderWidth !== undefined
  const borderColors = [...new Set(classWords.flatMap((word) => {
    const token = /^(?:[\w-]+:)*border-([\w-]+)(?:\/\d+)?$/.exec(word)?.[1]
    return token && (colors.includes(token) || token === 'transparent' || token === 'current') ? [token] : []
  }))]
  const componentPrefixes = (/--visual-component-color-prefixes\s*:\s*([^;]*);/.exec(theme)?.[1] ?? '')
    .split(',').map((prefix) => prefix.trim()).filter(Boolean)
  const sharedColors = [...new Set([...colors.filter((token) =>
    !componentPrefixes.some((prefix) => token === prefix || token.startsWith(prefix + '-'))), 'transparent'])]
  // The checkpoint supports static class strings in Canon's three definitions.
  for (const literal of literals) {
    const start = literal.index + 1
    const variant = variants.find((branch) => branch.start === start)?.name
    const size = sizes.find((branch) => branch.start === start)?.name
    for (const word of literal[2].matchAll(/\S+/g)) {
      const original = word[0]
      const iconSize = /^(\[&_svg:not\(\[class\*=['"]size-['"]\]\)\]:size-)([\d.]+)$/.exec(original)
      if (iconSize) {
        const [, prefix, value] = iconSize
        const offset = start + word.index
        slots.push({ id: `${offset}:${original}`, offset, original, label: 'Icon size', context: '', variant, size,
          choices: [...new Set([value, '3', '3.5', '4'])].map((choice) => prefix + choice),
          borderOff: '', borderWidth: undefined, opacity: null, colorChoices: [] as string[],
        })
        continue
      }
      const parsed = /^((?:(?:dark|hover|focus-visible|active|disabled|aria-invalid|md):)*)(\S+?)(?:\/(\d+)|\/\[(\d+(?:\.\d+)?)%\])?$/.exec(original)
      if (!parsed) continue
      const [, context, utility, integerAlpha, decimalAlpha] = parsed
      const alpha = integerAlpha ?? decimalAlpha
      const rule = [
        [/^p-([\d.]+)$/, spacing, 'Padding'],
        [/^px-([\d.]+)$/, spacing, 'Horizontal padding'],
        [/^py-([\d.]+)$/, spacing, 'Vertical padding'],
        [/^gap-([\d.]+)$/, spacing, 'Gap'],
        [/^size-([\d.]+|\[[\d.]+px\])$/, spacing, 'Size'],
        [/^text-([\w-]+)$/, types, 'Text size'],
        [/^font-([\w-]+)$/, weights, 'Font weight'],
        [/^duration-([\w-]+)$/, durations, 'Transition duration'],
        [/^ring-([0-4])$/, context.includes('focus-visible:') ? ['0', '1', '2', '3', '4'] : [], 'Focus ring width'],
        [/^ring-([\w-]+)$/, context.includes('focus-visible:') ? colors : [], 'Focus ring color'],
        [/^text-([\w-]+)$/, [...colors, 'transparent'], 'Text color'],
        [/^shadow-([\w-]+)$/, [...shadows, 'none'], 'Elevation'],
        [/^rounded-([\w-]+)$/, radii, 'Radius'],
        [/^bg-([\w-]+)$/, [...colors, 'transparent'], 'Background color'],
        [/^border-([\w-]+)$/, hasBorder ? borderColors : [], 'Border'],
      ] as const
      for (const [pattern, values, label] of rule) {
        const value = pattern.exec(utility)?.[1]
        if (!value || (!values.includes(value) && !(label === 'Size' && value.startsWith('['))) || (alpha && label !== 'Background color' && label !== 'Text color' && label !== 'Border' && label !== 'Focus ring color')) continue
        const prefix = context + utility.slice(0, -value.length)
        const offset = start + word.index
        const palette = label === 'Border' || label === 'Background color' || label === 'Text color' ? sharedColors : values
        const choices = palette.map((choice) => prefix + choice + original.slice(context.length + utility.length))
        slots.push({ id: `${offset}:${original}`, offset, original, label, context, choices, variant, size,
          borderOff: label === 'Border' ? ` ${context}border-0` : '',
          borderWidth: label === 'Border' ? Number(borderWidth) : undefined,
          opacity: alpha ? Number(alpha) : null,
          colorChoices: alpha ? palette.map((choice) => prefix + choice) : [],
        })
        break
      }
    }
  }
  return slots
}

export type VisualSlot = ReturnType<typeof discover>[number]

export const visualState = (context: string) => context.split(':')
  .filter((part) => part && part !== 'dark' && part !== 'md').join(':')

export function scopeVisualSlots(slots: VisualSlot[], {
  variant = 'default', size = 'default', dark = false, medium = false,
}: { variant?: string; size?: string; dark?: boolean; medium?: boolean } = {}) {
  return slots.filter((slot) => (!slot.variant || slot.variant === variant) && (!slot.size || slot.size === size)
    && (dark || !slot.context.includes('dark:')) && (medium || !slot.context.includes('md:')))
}

export function selectVisualProperties(slots: VisualSlot[], state = '') {
  const properties = new Map<string, VisualSlot>()
  const rank = (slot: VisualSlot) =>
    Number(Boolean(visualState(slot.context))) * 8 + Number(slot.context.includes('dark:')) * 4
    + Number(Boolean(slot.variant)) * 2 + Number(Boolean(slot.size)) + Number(slot.context.includes('md:')) * 4
  for (const slot of slots) {
    const context = visualState(slot.context)
    if (context && context !== state) continue
    const previous = properties.get(slot.label)
    if (!previous || rank(slot) >= rank(previous)) properties.set(slot.label, slot)
  }
  return properties
}

const visualGroups: Record<string, 'Layout' | 'Typography' | 'Appearance' | 'Behavior' | 'Icon' | 'Background'> = {
  Opacity: 'Background', Padding: 'Layout', 'Horizontal padding': 'Layout', 'Vertical padding': 'Layout', Gap: 'Layout', Size: 'Layout', 'Icon size': 'Icon',
  'Text size': 'Typography', 'Font weight': 'Typography', 'Transition duration': 'Behavior', 'Focus ring width': 'Appearance', Radius: 'Appearance', Elevation: 'Appearance',
}

export function visualControls(source: string, css: string, configuration: {
  variant?: string; size?: string; state?: string; dark?: boolean; medium?: boolean
} = {}) {
  const state = configuration.state === 'invalid' ? 'aria-invalid' : configuration.state === 'default' ? '' : configuration.state ?? ''
  const properties = selectVisualProperties(scopeVisualSlots(discover(source, css), configuration), state)
  const background = properties.get('Background color')
  const opacity = background?.opacity
  const editable = [...properties.values()].filter((slot) =>
    Object.hasOwn(visualGroups, slot.label) && (!state || visualState(slot.context) === state))
    .map(({ id, label, original, choices }) => ({ id, label, original, choices }))
  if (background && opacity != null) {
    const token = background.original.split('/')[0]
    editable.push({ id: background.id, original: background.original, label: 'Opacity', choices: Array.from({ length: 21 }, (_, index) => token + '/' + index * 5) })
  }
  return editable
    .map(({ id, label, original, choices }) => ({
      id, label, original, choices, group: visualGroups[label],
      focusColor: label === 'Focus ring width' ? properties.get('Focus ring color')?.original.split(':').at(-1)?.slice(5) : undefined,
    }))
}

export type VisualControl = ReturnType<typeof visualControls>[number]

export function previewBackgroundOpacity(control: VisualControl | undefined, value: unknown, trial?: string, useSourceColor = false) {
  if (!control || typeof value !== 'string' || value === control.original || !control.choices.includes(value)) return trial
  const match = /(?:^|:)bg-([\w-]+)\/(\d+)$/.exec(value)
  if (!match) return trial
  const [, token, opacity] = match
  const color = trial ?? (useSourceColor ? token === 'transparent' ? token : `var(--color-${token}, var(--${token}))` : undefined)
  return color && `color-mix(in oklab, ${color} ${opacity}%, transparent)`
}

export function discoverColorSlots(source: string, css: string, configuration?: Parameters<typeof scopeVisualSlots>[1] & { state?: string }) {
  const state = configuration?.state === 'invalid' ? 'aria-invalid'
    : configuration?.state === 'default' ? '' : configuration?.state ?? ''
  const properties = selectVisualProperties(scopeVisualSlots(discover(source, css), configuration), state)
  const border = properties.get('Border')
  const branch = border && variantBranches(source, 'variant').find(({ name }) => name === configuration?.variant)
  const width = branch && [...source.slice(branch.start, branch.start + branch.length)
    .matchAll(/(?:^|\s)border(?:-(\d+))?(?=\s|$)/g)].at(-1)
  return { border: border && width ? { ...border, borderWidth: Number(width[1] ?? 1) } : border,
    background: properties.get('Background color'), text: properties.get('Text color') }
}

export function discoverColorEditors(source: string, css: string, configuration?: Parameters<typeof discoverColorSlots>[2]) {
  const { border, background, text } = discoverColorSlots(source, css, configuration)
  if (!border && !background && !text) return
  const original = border?.original.slice(border.context.length)
  return {
    original, width: border?.borderWidth,
    enabledColor: text?.original.slice(text.context.length + 5),
    choices: border && original ? [...new Set([original, ...border.choices.map((choice) => choice.slice(border.context.length))])] : [],
    colors: {
      Background: background?.original.slice(background.context.length + 3),
      Text: text?.original.slice(text.context.length + 5),
    },
  }
}

export function visualChanges(source: string, css: string, edits: Edits) {
  const slots = discover(source, css)
  return Object.entries(edits).map(([id, value]) => {
    const slot = slots.find((entry) => entry.id === id)
    if (!slot) throw new Error('Visual source changed')
    const selected = slot.borderOff && value.endsWith(slot.borderOff) ? value.slice(0, -slot.borderOff.length) : value
    const color = /^(.*)\/(\d+)$/.exec(selected)
    const validColor = color && slot.colorChoices.includes(color[1])
      && Number(color[2]) <= 100 && Number(color[2]) % 5 === 0
    if (selected !== slot.original && !slot.choices.includes(selected) && !validColor) throw new Error('Unsupported visual value')
    return { ...slot, value }
  })
}

export function replaceValues(source: string, css: string, edits: Edits) {
  const changes = visualChanges(source, css, edits)
  for (const { offset, original, value } of changes.sort((a, b) => b.offset - a.offset)) {
    source = source.slice(0, offset) + value + source.slice(offset + original.length)
  }
  return source
}

export function codeDiff(path: string, source: string, updated: string) {
  if (source === updated) return ''
  const before = source.replace(/\n$/, '').split('\n')
  const after = updated.replace(/\n$/, '').split('\n')
  const lines = before.flatMap((line, index) =>
    line === after[index] ? [` ${line}`] : [`-${line}`, `+${after[index]}`])
  return [`--- a/${path}`, `+++ b/${path}`,
    `@@ -1,${before.length} +1,${after.length} @@`, ...lines, ''].join('\n')
}

export function borderVisibleByDefault(original?: string, width?: number) {
  return Boolean(width !== 0 && original && original.split('/')[0] !== 'border-transparent' && !original.endsWith('/0'))
}

// Resolve colors from an isolated import's own theme, including custom-property aliases.
export function importedThemeColors(css: string, dark = false) {
  const variables = new Map<string, string>()
  const darkVariables = new Map<string, string>()
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const target = /\.dark\b|\[data-theme=["']?dark/i.test(selector) ? darkVariables : variables
    if (target === darkVariables && !dark) continue
    for (const [, name, value] of body.matchAll(/--([\w-]+):\s*([^;{}]+);/g)) target.set(name, value.trim())
  }
  for (const [name, value] of darkVariables) variables.set(name, value)
  const resolve = (name: string, seen = new Set<string>()): string | undefined => {
    if (seen.has(name)) return
    seen.add(name)
    const value = variables.get(name)
    const alias = /^var\(--([\w-]+)\)$/.exec(value ?? '')?.[1]
    if (alias) return resolve(alias, seen)
    const relative = /^oklch\(from var\(--([\w-]+)\) l c h \/ ([\d.]+%?)\)$/.exec(value ?? '')
    if (relative) {
      const base = resolve(relative[1], seen)
      if (base) return `oklch(from ${base} l c h / ${relative[2]})`
    }
    if (/^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(?:oklch|oklab|rgb|rgba|hsl|hsla)\([\d.,% /+-]+\))$/i.test(value ?? '')) return value
  }
  return Object.fromEntries([...variables.keys()].flatMap((name) => {
    const value = resolve(name)
    return value ? [[name.replace(/^color-/, ''), value]] : []
  }))
}

export function importedColorPalette(css: string, dark = false) {
  const colors = importedThemeColors(css, dark)
  const aliases = new Set<string>()
  const palette = Object.fromEntries([...css.matchAll(/--color-([\w-]+-\d+|black|white)\s*:\s*([^;]+);/g)].flatMap(([, name, value]) => {
    if (!colors[name]) return []
    if (value.trim() === `var(--primitive-${name})`) aliases.add(`primitive-${name}`)
    return [[name, colors[name]]]
  }))
  for (const [name, color] of Object.entries(colors)) {
    if (name.startsWith('primitive-') && !aliases.has(name)) palette[name] = color
  }
  return palette
}

export function importedSemanticColors(css: string, dark = false) {
  const colors = importedThemeColors(css, dark)
  const primitives = importedColorPalette(css, dark)
  const names = /--color-([\w-]+)\s*:/g
  return Object.fromEntries([...css.matchAll(names)].flatMap(([, name]) =>
    !Object.hasOwn(primitives, name) && colors[name] ? [[name, colors[name]]] : []))
}
