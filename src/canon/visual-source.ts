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
  return [...block[1].matchAll(/(?:^|,)\s*(?:"([\w-]+)"|([\w-]+)):\s*"([^"\n]*)"/g)].map((match) => ({
    name: match[1] ?? match[2],
    start: start + match.index + match[0].lastIndexOf('"') - match[3].length,
    length: match[3].length,
  }))
}

export function discover(source: string, css: string) {
  const theme = [...css.matchAll(/@theme[^{}]*\{([^}]+)\}/g)].map((match) => match[1]).join('\n')
  const tokens = (kind: string) => [...new Set([...theme.matchAll(new RegExp(`--${kind}-([\\w-]+)\\s*:`, 'g'))].map((match) => match[1]))]
  const spacing = ['0', '0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4', '6', '8']
  const types = ['xs', 'sm', 'base', ...tokens('text')]
  const colors = tokens('color')
  const shadows = tokens('shadow')
  const radii = tokens('radius')
  const slots = []
  const variants = variantBranches(source, 'variant')
  const sizes = variantBranches(source, 'size')
  const literals = [...source.matchAll(/"([^"\n]*)"/g)]
  const classWords = literals.flatMap((literal) => literal[1].split(/\s+/))
  const borderWidth = classWords.includes('border') ? 1
    : classWords.map((word) => /^border-([1-9]\d*)$/.exec(word)?.[1]).find(Boolean)
  const hasBorder = borderWidth !== undefined
  const borderColors = [...new Set(classWords.flatMap((word) => {
    const token = /^(?:[\w-]+:)*border-([\w-]+)(?:\/\d+)?$/.exec(word)?.[1]
    return token && (colors.includes(token) || token === 'transparent') ? [token] : []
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
    for (const word of literal[1].matchAll(/\S+/g)) {
      const original = word[0]
      const parsed = /^((?:(?:dark|hover|focus-visible|active|disabled|aria-invalid|md):)*)([\w.-]+?)(?:\/(\d+))?$/.exec(original)
      if (!parsed) continue
      const [, context, utility, alpha] = parsed
      const rule = [
        [/^p-([\d.]+)$/, spacing, 'Padding'],
        [/^px-([\d.]+)$/, spacing, 'Horizontal padding'],
        [/^py-([\d.]+)$/, spacing, 'Vertical padding'],
        [/^gap-([\d.]+)$/, spacing, 'Gap'],
        [/^text-([\w-]+)$/, types, 'Text size'],
        [/^text-([\w-]+)$/, [...colors, 'transparent'], 'Text color'],
        [/^shadow-([\w-]+)$/, shadows, 'Elevation'],
        [/^rounded-([\w-]+)$/, radii, 'Radius'],
        [/^bg-([\w-]+)$/, [...colors, 'transparent'], 'Background color'],
        [/^border-([\w-]+)$/, hasBorder ? borderColors : [], 'Border'],
      ] as const
      for (const [pattern, values, label] of rule) {
        const value = pattern.exec(utility)?.[1]
        if (!value || !values.includes(value) || (alpha && label !== 'Background color' && label !== 'Border')) continue
        const prefix = context + utility.slice(0, -value.length)
        const offset = start + word.index
        const palette = label === 'Border' || label === 'Background color' || label === 'Text color' ? sharedColors : values
        const choices = palette.map((choice) => prefix + choice + (alpha ? '/' + alpha : ''))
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

const visualGroups: Record<string, 'Layout' | 'Typography' | 'Appearance'> = {
  Padding: 'Layout', 'Horizontal padding': 'Layout', 'Vertical padding': 'Layout', Gap: 'Layout',
  'Text size': 'Typography', Radius: 'Appearance', Elevation: 'Appearance',
}

export function visualControls(source: string, css: string, configuration: {
  variant?: string; size?: string; state?: string; dark?: boolean; medium?: boolean
} = {}) {
  const state = configuration.state === 'invalid' ? 'aria-invalid' : configuration.state === 'default' ? '' : configuration.state ?? ''
  return [...selectVisualProperties(scopeVisualSlots(discover(source, css), configuration), state).values()]
    .filter((slot) => Object.hasOwn(visualGroups, slot.label) && (!state || visualState(slot.context) === state))
    .map(({ id, label, original, choices }) => ({ id, label, original, choices, group: visualGroups[label] }))
}

export type VisualControl = ReturnType<typeof visualControls>[number]

export function discoverColorSlots(source: string, css: string, { variant = 'default', size = 'default', state = 'default' } = {}) {
  const context = state === 'invalid' ? 'aria-invalid:' : state === 'disabled' ? 'disabled:' : ''
  const slots = discover(source, css).filter((slot) =>
    (!slot.context || slot.context === context) && (!slot.variant || slot.variant === variant) && (!slot.size || slot.size === size))
  const byContext = (match: (slot: typeof slots[number]) => boolean) =>
    (context ? slots.findLast((slot) => slot.context === context && match(slot)) : undefined) ?? slots.findLast(match)
  const border = byContext((slot) => Boolean(slot.borderOff) && slot.opacity === null)
  const background = byContext((slot) => slot.label === 'Background color')
  const text = byContext((slot) => slot.label === 'Text color')
  return { border, background, text }
}

export function discoverColorEditors(source: string, css: string, configuration?: { variant?: string; size?: string; state?: string }) {
  const { border, background, text } = discoverColorSlots(source, css, configuration)
  if (!border && !background && !text) return
  const original = border?.original.slice(border.context.length)
  return {
    original, width: border?.borderWidth,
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
