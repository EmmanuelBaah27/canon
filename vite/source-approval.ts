import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { borderVisibleByDefault, discoverColorSlots, importedColorPalette, importedSemanticColors, variantBranches, visualChanges, visualControls } from '../src/canon/visual-source.ts'
import { borderProposalName } from '../src/canon/semantic-token-name.ts'
import { colorOpacity, sourceColorOpacity } from '../src/canon/color-trial.ts'

type Config = Parameters<typeof visualControls>[2]
type Change = { path: string; before: string; after: string }
type Span = { offset: number; before: string; after: string }

export function pinnedText(root: string, commit: string, path: string) {
  if (!/^[\da-f]{40}$/.test(commit) || !/^[\w./-]+$/.test(path)
    || path.split('/').some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new Error('Expected a pinned, repository-relative source file.')
  }
  const tree = execFileSync('git', ['ls-tree', commit, '--', path], { cwd: root, encoding: 'utf8' })
  if (!/^100(?:644|755) blob [a-f\d]+\t/.test(tree)) throw new Error('The source must be a committed regular file.')
  return execFileSync('git', ['show', `${commit}:${path}`], { cwd: root, encoding: 'utf8' })
}

function assertCurrent(root: string, changes: Change[]) {
  if (realpathSync(root) !== root) throw new Error('The connected checkout moved. Reconnect before applying.')
  for (const { path, before } of changes) {
    const file = resolve(root, path)
    try {
      execFileSync('git', ['diff', '--cached', '--quiet', '--', path], { cwd: root, stdio: 'pipe' })
    } catch {
      throw new Error(`There are staged changes at ${path}. Review them before applying this patch.`)
    }
    if (!file.startsWith(root + '/') || realpathSync(file) !== file || !lstatSync(file).isFile()
      || readFileSync(file, 'utf8') !== before) {
      throw new Error(`Source changed at ${path}. Reconnect and review the new source.`)
    }
  }
}

function patchFor({ path, before, after }: Change) {
  const lines = (text: string, prefix: string) => {
    if (!text) return { count: 0, patch: [] }
    const content = text.split('\n')
    const newline = content.at(-1) === ''
    if (newline) content.pop()
    const patch = content.map((line) => prefix + line)
    if (!newline) patch.push('\\ No newline at end of file')
    return { count: content.length, patch }
  }
  const old = lines(before, '-')
  const next = lines(after, '+')
  return [`--- a/${path}`, `+++ b/${path}`, `@@ -${old.count ? 1 : 0},${old.count} +${next.count ? 1 : 0},${next.count} @@`,
    ...old.patch, ...next.patch, ''].join('\n')
}

function diffFor({ before, after }: Change) {
  const directory = mkdtempSync(join(tmpdir(), 'canon-review-'))
  try {
    const previous = join(directory, 'before')
    const next = join(directory, 'after')
    writeFileSync(previous, before, { mode: 0o600 })
    writeFileSync(next, after, { mode: 0o600 })
    try {
      return execFileSync('git', ['diff', '--no-index', '--no-color', '--no-ext-diff', '--no-textconv', '--unified=2', '--', previous, next],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (cause) {
      const error = cause as { status?: number; stdout?: string }
      if (error.status !== 1 || !error.stdout) throw cause
      return error.stdout.split('\n').slice(4).map((line) =>
        line.startsWith('+') || line.startsWith('-') ? line[0] + ' ' + line.slice(1) : line).join('\n')
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

export const checkoutCommit = (root: string) => execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
type Proposal = { id: string; draftId: string; revision: number; root: string; head: string; changes: Change[]; applied?: boolean }

export function sourceApprovals() {
  const reviews = new Map<string, Proposal>()
  return {
    prepare(root: string, draftId: string, revision: number, changes: Change[]) {
      if (!changes.length) throw new Error('There are no source changes to approve for this configuration.')
      const files = changes.map((change) => ({ path: change.path, diff: diffFor(change) }))
      try { assertCurrent(root, changes) }
      catch (cause) { return { files, applyBlocked: (cause as Error).message } }
      const id = randomUUID()
      for (const [key, review] of reviews) if (review.draftId === draftId && !review.applied) reviews.delete(key)
      reviews.set(id, { id, root, head: checkoutCommit(root), draftId, revision, changes })
      return { id, files }
    },
    apply(id: unknown, draftId: unknown, revision: unknown) {
      const review = typeof id === 'string' ? reviews.get(id) : undefined
      if (!review || review.draftId !== draftId || review.revision !== revision) throw new Error('The draft changed. Review the current edits again.')
      if (review.applied) return review.changes.map(({ path }) => path)
      if (checkoutCommit(review.root) !== review.head) throw new Error('The checkout changed. Review the source again.')
      assertCurrent(review.root, review.changes)
      try {
        const patch = review.changes.map(patchFor).join('')
        execFileSync('git', ['apply', '--check', '--whitespace=nowarn', '-'], { cwd: review.root, input: patch, stdio: 'pipe' })
        execFileSync('git', ['apply', '--whitespace=nowarn', '-'], { cwd: review.root, input: patch, stdio: 'pipe' })
      } catch {
        throw new Error('Git could not apply the reviewed patch. Check the listed files and review the draft again.')
      }
      review.applied = true
      return review.changes.map(({ path }) => path)
    },
  }
}

type SourceRange = { start: number; end: number }

export function maskVisualRanges(source: string, excluded: SourceRange[]) {
  const ranges = [...excluded].sort((left, right) => left.start - right.start)
  let cursor = 0
  let masked = ''
  for (const range of ranges) {
    const start = Math.max(cursor, range.start)
    if (start >= range.end) continue
    masked += source.slice(cursor, start) + source.slice(start, range.end).replace(/[^\n]/g, ' ')
    cursor = range.end
  }
  return masked + source.slice(cursor)
}

export function visualDraft(source: string, css: string, configuration: Config, raw: unknown, range?: { start: number; end: number }) {
  const part = range ? source.slice(range.start, range.end) : ''
  const controls = visualControls(part, css, configuration)
  const values = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const edits = Object.fromEntries(controls.flatMap(({ id, choices, original }) => {
    const value = values[id]
    return typeof value === 'string' && value !== original && choices.includes(value) ? [[id, value]] : []
  }))
  const spans = visualChanges(part, css, edits).map(({ offset, original, value, label, variant }) => {
    const base = range?.start ?? 0
    // A variant-specific focus edit overrides the shared width inside its own branch.
    const selectedVariant = configuration?.variant
    const branch = label === 'Focus ring width' && !variant && selectedVariant
      ? variantBranches(part, 'variant').find(({ name }) => name === selectedVariant)
      : undefined
    return branch
      ? { offset: base + branch.start + branch.length, before: '', after: ' ' + value }
      : { offset: base + offset, before: original, after: value }
  })
  return { controls, spans }
}

export function applySpans(source: string, spans: Span[]) {
  let previous = source.length
  for (const span of [...spans].sort((a, b) => b.offset - a.offset)) {
    if (span.offset + span.before.length > previous || source.slice(span.offset, span.offset + span.before.length) !== span.before) {
      throw new Error('The changes do not identify separate, exact source locations.')
    }
    source = source.slice(0, span.offset) + span.after + source.slice(span.offset + span.before.length)
    previous = span.offset
  }
  return source
}

type SourceTarget = {
  name: string; values: Record<string, unknown>; configuration: Config; range?: SourceRange; excluded?: SourceRange[]
}

type VisualTokenChoice = {
  id: string; property: string; exactValue: string
  options: { name: string; utility: string; value: string }[]
}

const visualTokenKinds: Record<string, { variable: string; utility: string }> = {
  Radius: { variable: 'radius', utility: 'rounded' },
  Elevation: { variable: 'shadow', utility: 'shadow' },
  'Text size': { variable: 'text', utility: 'text' },
  'Font weight': { variable: 'font-weight', utility: 'font' },
  'Transition duration': { variable: 'transition-duration', utility: 'duration' },
  Padding: { variable: 'spacing', utility: 'p' },
  'Horizontal padding': { variable: 'spacing', utility: 'px' },
  'Vertical padding': { variable: 'spacing', utility: 'py' },
  Gap: { variable: 'spacing', utility: 'gap' },
  Size: { variable: 'spacing', utility: 'size' },
  'Icon size': { variable: 'spacing', utility: 'size' },
}

function declaredVisualTokens(theme: string, control: ReturnType<typeof visualControls>[number]) {
  const kind = visualTokenKinds[control.label]
  if (!kind) return []
  const context = /^(?:(?:dark|hover|focus-visible|active|disabled|aria-invalid|md):)*/.exec(control.original)?.[0] ?? ''
  return [...theme.matchAll(new RegExp(`--${kind.variable}-([\\w-]+)\\s*:\\s*([^;{}]+);`, 'g'))]
    .map(([, name, value]) => ({ name: `${kind.variable}-${name}`, utility: `${context}${kind.utility}-${name}`, value: value.trim() }))
}

function collectSourceEdits(editedSource: string, theme: string, { values, configuration, range, name, excluded = [] }: SourceTarget) {
  const ownedSource = maskVisualRanges(editedSource, excluded)
  const part = range ? ownedSource.slice(range.start, range.end) : ownedSource
  const slots = discoverColorSlots(part, theme, configuration)
  const visual = values.visualSlots
    ? [false, true].flatMap((dark) => [false, true].map((medium) =>
      visualDraft(ownedSource, theme, { ...configuration, dark, medium }, values.visualSlots, range)))
    : []
  const spans: Span[] = visual.flatMap(({ spans }) => spans)
  const visualTokenChoices: VisualTokenChoice[] = []
  const controls = new Map(visual.flatMap(({ controls }) => controls.map((control) => [control.id, control] as const)))
  for (const control of controls.values()) {
    const selected = values.visualSlots && typeof values.visualSlots === 'object'
      ? (values.visualSlots as Record<string, unknown>)[control.id] : undefined
    if (typeof selected !== 'string' || selected === control.original || !control.choices.includes(selected)) continue
    const options = declaredVisualTokens(theme, control)
    const chosen = values[`useVisualToken:${control.id}`]
    if (chosen !== undefined && chosen !== '@exact') {
      const option = options.find(({ name: token }) => token === chosen)
      if (!option) throw new Error(`Choose an existing ${control.label.toLowerCase()} token from the approved source.`)
      for (const span of spans) {
        if (span.after === selected && span.before === control.original) span.after = option.utility
      }
    }
    visualTokenChoices.push({ id: control.id, property: control.label, exactValue: selected, options })
  }
  const definitions = new Map<string, string>()
  const colorChoices: { property: string; shade: string; opacity: number; options: { name: string; light?: string; dark?: string }[] }[] = []
  const add = (offset: number, before: string, after: string) => {
    if (before === after) return
    if (offset < 0 || part.slice(offset, offset + before.length) !== before) throw new Error('The edit cannot be mapped to one source location.')
    const absoluteOffset = offset + (range?.start ?? 0)
    const insertion = before === '' && spans.find((span) => span.offset === absoluteOffset && span.before === '')
    if (insertion) {
      if (!insertion.after.includes(after)) insertion.after += after
    } else spans.push({ offset: absoluteOffset, before, after })
  }
  const border = slots.border
  const borderUtility = border?.original.slice(border.context.length)
  const visibleByDefault = borderVisibleByDefault(borderUtility, border?.borderWidth)
  const setBorderColor = (value: string) => {
    if (!border) return
    const variant = configuration?.variant
    const branch = !border.variant && variant && variantBranches(part, 'variant').find(({ name }) => name === variant)
    if (branch) add(branch.start + branch.length, '', ' ' + value)
    else add(border.offset, border.original, value)
  }
  const width = values.borderVisible === false && visibleByDefault ? '0'
    : values.borderWidth ?? (values.borderVisible === true && border?.borderWidth === 0 ? '1' : undefined)
  const proposal = values.borderProposal
  if (border && values.borderVisible === true && !borderVisibleByDefault(borderUtility)
    && !(proposal && typeof proposal === 'object' && 'primitive' in proposal && proposal.primitive === values.tryBorderColor)) {
    setBorderColor(border.context + 'border-current')
  }
  if (border && typeof width === 'string' && /^(?:0|1|2|4|8)$/.test(width) && width !== String(border.borderWidth)) {
    const literal = [...part.matchAll(/(["'])([^\n]*?)\1/g)]
      .find((match) => match.index < border.offset && border.offset < match.index + match[0].length - 1)
    if (!literal) throw new Error('This border width has no exact source binding.')
    const start = literal.index
    const end = start + literal[0].length - 1
    const snippet = part.slice(start + 1, end)
    const candidates = [...snippet.matchAll(/(?:^|\s)((?:(?:dark|hover|focus-visible|active|disabled|aria-invalid|md):)*border(?:-[0-9]+)?)(?=\s|$)/g)]
      .filter((match) => match[1].startsWith(border.context) && !match[1].slice(border.context.length).includes(':'))
    const selectedVariant = configuration?.variant
    const variant = selectedVariant && variantBranches(part, 'variant').find(({ name }) => name === selectedVariant)
    const utility = border.context + (width === '1' ? 'border' : `border-${width}`)
    if (variant && (!border.variant || !candidates.length)) {
      add(variant.start + variant.length, '', ' ' + utility)
    } else if (candidates.length === 1) {
      const match = candidates[0]
      add(start + 1 + match.index + match[0].indexOf(match[1]), match[1], utility)
    } else if (!candidates.length && border.context) {
      add(border.offset, border.original, border.original + ' ' + utility)
    } else throw new Error('This border width has no unique source binding.')
  }
  if (border && typeof values.borderColor === 'string' && values.borderColor !== border.original.slice(border.context.length + 7)) {
    const next = border.context + 'border-' + values.borderColor
    if (!border.choices.includes(next)) throw new Error('Select a border color from the connected design system.')
    add(border.offset, border.original, next)
  }
  for (const [property, slot, prefix] of [
    ['Border', slots.border, 'border'], ['Background', slots.background, 'bg'], ['Text', slots.text, 'text'], ['Icon', undefined, 'text'],
  ] as const) {
    const trial = values[`try${property}Color`]
    const opacity = colorOpacity(values[`try${property}Opacity`])
    const shadeChanged = typeof trial === 'string' && trial !== 'current'
    if (!shadeChanged && opacity === undefined) continue
    if (property === 'Border' && (!border || !(values.borderVisible ?? visibleByDefault))) continue
    const suffix = (amount: number | undefined) => amount === undefined || amount === 100 ? ''
      : Number.isInteger(amount) ? `/${amount}` : `/[${amount}%]`
    const applyColor = (token?: string) => {
      if (slot) {
        const selectedOpacity = opacity ?? sourceColorOpacity(slot.original)
        const original = slot.original.replace(/\/\d+(?:\.\d+)?$|\/\[\d+(?:\.\d+)?%\]$/, '')
        const utility = (token ? `${slot.context}${prefix}-${token}` : original) + suffix(selectedOpacity)
        const pending = spans.find((span) => span.offset === slot.offset + (range?.start ?? 0) && span.before === slot.original)
        if (pending) pending.after = utility
        else if (property === 'Border' && !visibleByDefault) setBorderColor(utility)
        else add(slot.offset, slot.original, utility)
      } else if (property === 'Icon') {
        const candidates = [...part.matchAll(/(?:\[&_svg\]:|data-\[variant=destructive\]:\*:\[svg\]:)text-[\w-]+(?:\/\d+|\/\[\d+(?:\.\d+)?%\])?/g)]
        if (candidates.length !== 1) throw new Error('This icon color has no unique source binding.')
        const match = candidates[0]
        const selectedOpacity = opacity ?? sourceColorOpacity(match[0])
        const utility = match[0].replace(/text-([\w-]+)(?:\/\d+|\/\[\d+(?:\.\d+)?%\])?$/, (_, current) => 'text-' + (token ?? current) + suffix(selectedOpacity))
        add(match.index, match[0], utility)
      } else throw new Error(`This ${property.toLowerCase()} color has no exact source binding.`)
    }
    if (!shadeChanged) {
      applyColor()
      continue
    }
    const light = importedSemanticColors(theme)
    const dark = importedSemanticColors(theme, true)
    const options = [...new Set([...Object.keys(light), ...Object.keys(dark)])].map((name) =>
      ({ name, light: light[name], dark: dark[name] }))
    if (options.length) colorChoices.push({ property, shade: trial, opacity: opacity ?? sourceColorOpacity(slot?.original), options })
    const existingRole = values[`use${property}Semantic`]
    if (existingRole !== undefined && existingRole !== '' && existingRole !== '@shade') {
      if (!options.some(({ name }) => name === existingRole) || typeof existingRole !== 'string') {
        throw new Error('Choose an existing semantic color from the approved source.')
      }
      applyColor(existingRole)
      continue
    }
    const proposal = values[property.toLowerCase() + 'Proposal']
    if (!proposal || typeof proposal !== 'object' || !('primitive' in proposal) || proposal.primitive !== trial) {
      if (!Object.keys(importedColorPalette(theme, configuration?.dark)).length
        && Object.hasOwn(importedSemanticColors(theme, configuration?.dark), trial) && slot) {
        applyColor(trial)
      }
      continue
    }
    if (!/^[a-z]+(?:-[a-z]+)*(?:-\d+)?$/.test(trial)) throw new Error('The trial does not identify a supported primitive.')
    const primitive = trial.startsWith('primitive-') ? `--${trial}` : `--color-${trial}`
    if (!theme.includes(primitive + ':') && !(/@import\s+["']tailwindcss["']/.test(theme)
      && /^(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950)|black|white)$/.test(trial))) {
      throw new Error('The proposed primitive is missing from the connected theme.')
    }
    if (existingRole === '@shade') {
      applyColor(trial.startsWith('primitive-') ? `[var(${primitive})]` : trial)
      continue
    }
    const qualifiers = [slot?.variant, slot?.size, ...slot?.context.split(':') ?? []].filter((value) => value && value !== 'default')
    const token = borderProposalName(name, [property, ...qualifiers].join('-'))
    const definition = `var(${primitive})`
    const saved = theme.match(new RegExp(`${token}\\s*:\\s*([^;]+);`))
    if (saved && saved[1].trim() !== definition) throw new Error(`The semantic token ${token} already has a different value.`)
    if (!saved) definitions.set(token, definition)
    applyColor(token.slice(8))
  }
  return { spans, definitions, colorChoices, visualTokenChoices }
}

type SourcePlan = { root: string; commit: string; path: string; source: string; editedSource: string; tokenPaths: string[] }

export function planDraftSourceEdits({ root, commit, path, source, editedSource, tokenPaths }: SourcePlan, targets: SourceTarget[]) {
  const themes = tokenPaths.filter((file) => file.endsWith('.css')).map((file) => ({ path: file, before: pinnedText(root, commit, file) }))
  const theme = themes.map(({ before }) => before).join('\n')
  const spans = new Map<number, Span>()
  const definitions = new Map<string, string>()
  const visualTokenChoices: (VisualTokenChoice & { target: number; name: string })[] = []
  const colorChoices = targets.flatMap((target, index) => {
    const edits = collectSourceEdits(editedSource, theme, target)
    for (const span of edits.spans) {
      const previous = spans.get(span.offset)
      if (previous && (previous.before !== span.before || previous.after !== span.after)) {
        throw new Error('Two draft edits change the same source value differently.')
      }
      spans.set(span.offset, span)
    }
    for (const [token, value] of edits.definitions) {
      if (definitions.has(token) && definitions.get(token) !== value) {
        throw new Error(`Two draft edits propose different values for ${token}.`)
      }
      definitions.set(token, value)
    }
    visualTokenChoices.push(...edits.visualTokenChoices.map((choice) => ({ ...choice, target: index, name: target.name })))
    return edits.colorChoices.map((choice) => ({ ...choice, target: index, name: target.name }))
  })
  const after = applySpans(editedSource, [...spans.values()])
  const changes: Change[] = source === after ? [] : [{ path, before: source, after }]
  if (definitions.size) {
    const owners = themes.filter(({ before }) => /@theme(?:\s+inline)?\s*\{/.test(before))
    if (owners.length !== 1) throw new Error('The connected design system needs one declared CSS theme for new semantic tokens.')
    const owner = owners[0]
    const block = /@theme(?:\s+inline)?\s*\{/.exec(owner.before)!
    const offset = block.index + block[0].length
    const text = [...definitions].map(([token, value]) => `\n  ${token}: ${value};`).join('')
    changes.push({ ...owner, after: owner.before.slice(0, offset) + text + owner.before.slice(offset) })
  }
  return { changes, semanticTokens: [...definitions].map(([name, value]) => ({ name, value })), colorChoices, visualTokenChoices }
}

export function planSourceEdits(input: SourcePlan & SourceTarget) {
  return planDraftSourceEdits(input, [input]).changes
}
