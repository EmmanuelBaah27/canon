import { TokenSelectorLabel, TokenSwatch } from '@/components/ui/token-selector-label'
import { UnderlinedOptionLabel, underlinedOption, underlinedOptions } from '@/components/ui/underlined-option'
import { useEffect, useMemo, useState } from 'react'
import type { RepositoryConnection } from '@canon/core'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { readConnectedRepository, RepositoryActions } from '@/canon/repository-actions'
import { HomeHeader } from './home-header'
import { HomeEmptyState } from './empty-state'
import { SourceSearchInput } from './source-search'
import { colorOpacity, withColorOpacity } from './style-color-values'

function TokenName({ name }: { name: string }) {
  return <span data-css-token={name} title={name}>{name.replace(/^--/, '')}</span>
}

function copyTokenNames(event: ClipboardEvent) {
  const selection = window.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return
  const range = selection.getRangeAt(0)
  const names = [...document.querySelectorAll<HTMLElement>('table [data-css-token]')]
    .filter((label) => selection.containsNode(label, true) && label.firstChild && selection.containsNode(label.firstChild))
  if (!names.length) return
  let text = selection.toString()
  for (const label of names.reverse()) {
    const before = range.cloneRange()
    before.setEnd(label.firstChild!, 0)
    const visible = label.textContent ?? ''
    // Selection serialization can insert line breaks between cells.
    const position = before.toString().replace(/\s/g, '').length
    let index = 0
    let count = 0
    while (index < text.length && count < position) {
      if (!/\s/.test(text[index])) count++
      index++
    }
    while (/\s/.test(text[index] ?? '')) index++
    if (text.slice(index, index + visible.length) === visible) {
      text = text.slice(0, index) + label.dataset.cssToken + text.slice(index + visible.length)
    }
  }
  if (!event.clipboardData) return
  event.clipboardData.setData('text/plain', text)
  event.preventDefault()
}
type ManagedStyle = {
  name: string
  light: string
  dark?: string
  scope: 'theme' | 'root'
  category: 'Primitive' | 'Color' | 'Typography' | 'Radius' | 'Elevation' | 'Size' | 'Motion' | 'Other'
}

async function request<T>(action: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/__lab/${action}`, init)
  const body = await response.json() as T & { error?: string }
  if (!response.ok) throw new Error(body.error ?? `Request failed with ${response.status}`)
  return body
}

const textColumns = ['Size', 'Line height', 'Weight', 'Letter spacing']
const textSuffixes = ['', '--line-height', '--font-weight', '--letter-spacing']

function StyleEditDialog({ name, description, busy, error, canSave, close, save, children }: {
  name?: string
  description: string
  busy: boolean
  error: string
  canSave: boolean
  close: () => void
  save: () => void
  children: ReactNode
}) {
  return (
    <Dialog open={Boolean(name)} onOpenChange={(open) => { if (!open && !busy) close() }}>
      <DialogContent className="gap-4 p-6">
        <div className="flex flex-col gap-2 pr-8">
          <DialogTitle>Edit {name}</DialogTitle>
          <DialogDescription className="text-small-regular text-muted-foreground">{description}</DialogDescription>
        </div>
        <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); if (canSave && !busy) save() }}>
          {children}
          {error && <p role="alert" className="text-small-regular text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
            <Button type="submit" disabled={busy || !canSave}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function TextStyleTable({ styles, onSave }: { styles: ManagedStyle[]; onSave: (name: string, values: string[]) => Promise<void> }) {
  const [editing, setEditing] = useState<string>()
  const [values, setValues] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const byName = new Map(styles.map((style) => [style.name, style.light]))
  const rows = styles.filter(({ name }) => !name.slice(2).includes('--'))

  async function save(name: string) {
    setSaving(true)
    setError('')
    try {
      await onSave(name, values)
      setEditing(undefined)
    } catch (caught) {
      setError((caught as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="flex flex-col gap-2 [&+section]:mt-2">
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-max text-left text-small-regular">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">Style</th>
              <th scope="col" className="px-4 py-2 font-medium">Preview</th>
              {textColumns.map((label) => <th key={label} scope="col" className="px-4 py-2 font-medium">{label}</th>)}
              <th scope="col" className="px-4 py-2"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map(({ name }) => {
              const current = textSuffixes.map((suffix) => byName.get(name + suffix) ?? '')
              return (
                <tr key={name}>
                  <th scope="row" className="px-4 py-2 font-mono font-normal">
                    <TokenName name={name} />
                  </th>
                  <td className="px-4 py-2">
                    <span className="block font-sans text-muted-foreground" style={{ fontSize: current[0], lineHeight: current[1], fontWeight: current[2], letterSpacing: current[3] }}>Sample text</span>
                  </td>
                  {textColumns.map((label, index) => (
                    <td key={label} className="px-4 py-2 font-mono">
                      {current[index]}
                    </td>
                  ))}
                  <td className="px-4 py-2 text-right">
                    <Button variant="ghost" aria-label={`Edit ${name.slice(2)}`} disabled={saving} onClick={() => { setEditing(name); setValues(current); setError('') }}>Edit</Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <StyleEditDialog name={editing?.slice(2)} description="Save these typography settings for review."
        busy={saving} error={error}
        canSave={values.every((value) => value.trim()) && values.some((value, index) => value !== byName.get(editing + textSuffixes[index]))}
        close={() => { setEditing(undefined); setError('') }} save={() => { if (editing) void save(editing) }}>
        <div className="grid grid-cols-2 gap-2">
          {textColumns.map((label, index) => (
            <label key={label} className="flex flex-col gap-1 text-small-regular">
              {label}
              <Input disabled={saving} value={values[index] ?? ''} onChange={(event) => {
                const value = event.target.value
                setValues((previous) => previous.map((entry, position) => position === index ? value : entry))
              }} />
            </label>
          ))}
        </div>
      </StyleEditDialog>
    </section>
  )
}

type ConnectedTextStyle = { name: string; values: string[]; paths: string[] }
type SavedTextStyle = { id: string; values: string[]; before: string[]; paths: string[] }

function ConnectedTypography({ connection, query, searchField }: { connection: RepositoryConnection; query: string; searchField: ReactNode }) {
  const [styles, setStyles] = useState<ConnectedTextStyle[]>()
  const [drafts, setDrafts] = useState<Record<string, SavedTextStyle>>({})
  const [applying, setApplying] = useState<string>()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  function post<T>(action: string, data: object = {}) {
    return request<T>(`typography/${action}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ connection, ...data }),
    })
  }

  useEffect(() => {
    let active = true
    setError('')
    setStyles(undefined)
    void post<{ styles: ConnectedTextStyle[] }>('list').then(({ styles }) => {
      if (!active) return
      setStyles(styles)
      setError('')
    }).catch((cause: Error) => { if (active) setError(cause.message) })
    return () => { active = false }
  }, [connection])

  async function save(token: string, values: string[]) {
    const name = token.slice('--text-'.length)
    const draft = await post<SavedTextStyle>('save', { name, values })
    setDrafts((previous) => ({ ...previous, [name]: draft }))
    setNotice('')
  }

  async function apply(name: string) {
    setApplying(name)
    setError('')
    try {
      const { branch, commit } = await post<{ branch: string; commit: string }>('apply', { id: drafts[name].id })
      setNotice(`Created local review branch ${branch} at ${commit.slice(0, 8)}.`)
      setDrafts((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== name)))
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setApplying(undefined)
    }
  }

  const search = query.trim().toLowerCase()
  const visibleStyles = styles?.filter(({ name, values, paths }) => `text-${name} ${(drafts[name]?.values ?? values).join(' ')} ${paths.join(' ')}`.toLowerCase().includes(search))
  const entries: ManagedStyle[] = visibleStyles?.flatMap(({ name, values }) => textSuffixes.map((suffix, index) => ({
    name: `--text-${name}${suffix}`, light: (drafts[name]?.values ?? values)[index], scope: 'theme', category: 'Typography',
  }))) ?? []
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="px-2 text-base-medium">Text styles</h3>
        {searchField}
      </div>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {notice && <p role="status" className="text-muted-foreground">{notice}</p>}
      {!styles && !error && <p role="status">Loading typography…</p>}
      {styles?.length === 0 && <p>No editable text styles were found in the approved CSS token files.</p>}
      {Boolean(styles?.length) && visibleStyles?.length === 0 && <p>No matching text styles.</p>}
      {entries.length > 0 && <TextStyleTable styles={entries} onSave={save} />}
      {Object.entries(drafts).map(([name, draft]) => (
        <section key={name} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
          <div>
            <h3 className="text-base-medium">Apply {name}</h3>
            <p className="text-small-regular text-muted-foreground">{draft.paths.join(', ')}</p>
            <p className="text-small-regular text-muted-foreground">{draft.before.join(' · ')} → {draft.values.join(' · ')}</p>
          </div>
          <Button disabled={Boolean(applying)} onClick={() => void apply(name)}>{applying === name ? 'Applying…' : 'Apply to review branch'}</Button>
        </section>
      ))}
    </div>
  )
}

type ConnectedToken = { name: string; value: string; path: string; dark?: boolean }
type ReviewedColor = { repositoryId: string; token: ConnectedToken; value: string; branch: string }
type TokenView = 'colors' | 'spacing' | 'other'
const colorScopes = ['Primitive', 'Semantic', 'Component'] as const
type ColorScope = typeof colorScopes[number]
const colorChips: readonly ColorScope[] = ['Semantic', 'Primitive', 'Component']
const primitiveOrder = new Intl.Collator('en', { numeric: true })
const semanticColorOrder = [
  'background', 'foreground', 'canvas', 'card', 'popover',
  'muted', 'faint', 'skeleton',
  'primary', 'secondary', 'accent',
  'border', 'input', 'ring', 'signal',
  'success', 'warning', 'destructive',
  'tooltip',
]

function semanticColorRank(name: string) {
  const role = name.replace(/^--(?:semantic-)?(?:color-)?/, '')
  const rank = semanticColorOrder.findIndex((prefix) => role === prefix || role.startsWith(prefix + '-'))
  return rank === -1 ? semanticColorOrder.length : rank
}

function isColor(value: string) {
  return !value.includes('var(') && CSS.supports('color', value) && !/^(?:inherit|initial|unset|revert(?:-layer)?|currentcolor)$/i.test(value)
}

function isDirectColor(value: string) {
  return /^(?:#|(?:oklch|oklab|rgb|rgba|hsl|hsla)\()/i.test(value) && isColor(value)
}

const colorReference = /^(?:oklch\(from )?var\(\s*(--[\w-]+)\s*\)(?: l c h \/ [\d.]+%?\))?$/

function resolveColors(value: string, values: ReadonlyMap<string, Set<string>>, visited = new Set<string>()): { color: string; primitive?: string }[] {
  if (isColor(value)) return [{ color: value }]
  const target = colorReference.exec(value)?.[1]
  const definitions = target && values.get(target)
  if (!target || !definitions || visited.has(target)) return []
  const path = new Set(visited).add(target)
  const resolved = [...definitions].map((definition) => resolveColors(definition, values, path).map(({ color, primitive }) => ({
    color: value.replace(/var\([^)]+\)/, color),
    primitive: primitive ?? (colorScope({ name: target, value: definition }) === 'Primitive' && isColor(definition) ? target : undefined),
  })))
  return resolved.every((colors) => colors.length > 0) ? resolved.flat() : []
}

function tokenView({ name }: ConnectedToken, resolvedColor?: string): TokenView {
  if (/^--(?:spacing|space|gap|padding|margin)(?:-|$)/.test(name)) return 'spacing'
  if (resolvedColor) return 'colors'
  return 'other'
}

function colorScope({ name, value }: Pick<ConnectedToken, 'name' | 'value'>): ColorScope | undefined {
  if (/^--semantic-/.test(name)) return 'Semantic'
  if (/^--component-/.test(name)) return 'Component'
  if (/^--color-(?:black|white)$/.test(name) || /^--primitive-/.test(name) || (/^--color-[\w-]+-(?:\d+|white|black)(?:-alpha)?$/.test(name) && isColor(value))) return 'Primitive'
}

function ConnectedTokenList({ connection, view, query, scope, searchField }: { connection: RepositoryConnection; view: TokenView; query: string; scope: ColorScope; searchField: ReactNode }) {
  const [tokens, setTokens] = useState<ConnectedToken[]>()
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<ConnectedToken & { colors: string[] }>()
  const [value, setValue] = useState('')
  const [opacity, setOpacity] = useState('')
  const editedValue = withColorOpacity(value, opacity)
  const [saved, setSaved] = useState<{ token: ConnectedToken; draft: SavedTextStyle }>()
  const reviewKey = `canon.styles-reviewed-color:${connection.id}`
  const [reviewedColor, setReviewedColor] = useState<ReviewedColor | undefined>(() => {
    try { return JSON.parse(sessionStorage.getItem(reviewKey) ?? 'null') ?? undefined }
    catch { return undefined }
  })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  async function submit(apply: boolean) {
    setBusy(true)
    setError('')
    try {
      const headers = { 'content-type': 'application/json' }
      if (apply && saved) {
        const { branch } = await request<{ branch: string }>('tokens/apply', {
          method: 'POST', headers, body: JSON.stringify({ connection, id: saved.draft.id }),
        })
        const reviewed = { repositoryId: connection.id, token: saved.token, value: saved.draft.values[0], branch }
        setReviewedColor(reviewed)
        try { sessionStorage.setItem(reviewKey, JSON.stringify(reviewed)) } catch { /* Keep the value visible in this view. */ }
        setSaved(undefined)
        setNotice(`Saved ${saved.token.name} to review branch ${branch}. The table shows the saved value for that branch.`)
      } else if (editing) {
        const draft = await request<SavedTextStyle>('tokens/save-color', {
          method: 'POST', headers,
          body: JSON.stringify({ connection, path: editing.path, name: editing.name, before: editing.value, value: editedValue.trim() }),
        })
        setSaved({ token: editing, draft })
        setEditing(undefined)
        setNotice('')
      }
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    let active = true
    setError('')
    setTokens(undefined)
    void request<{ tokens: ConnectedToken[] }>('tokens/list', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ connection }),
    }).then(({ tokens }) => {
      if (!active) return
      setTokens(tokens)
      setError('')
    })
      .catch((cause: Error) => { if (active) setError(cause.message) })
    return () => { active = false }
  }, [connection])

  const search = query.trim().toLowerCase()
  const catalog = useMemo(() => {
    const light = new Map<string, Set<string>>()
    const overrides = new Map<string, Set<string>>()
    for (const { name, value, dark } of tokens ?? []) {
      const theme = dark ? overrides : light
      const definitions = theme.get(name) ?? new Set<string>()
      definitions.add(value)
      theme.set(name, definitions)
    }
    const dark = new Map([...light, ...overrides])
    const aliases = new Set<string>()
    for (const token of tokens ?? []) {
      if (token.name.startsWith('--color-') && token.value === `var(--${token.name.slice(8)})`) {
        aliases.add(token.name)
        aliases.add(`--${token.name.slice(8)}`)
      }
    }
    const componentPrefixes = tokens?.find(({ name }) => name === '--visual-component-color-prefixes')
      ?.value.split(',').map((prefix) => prefix.trim()).filter(Boolean) ?? []
    return tokens?.map((token) => {
      const lightValues = token.dark ? [] : resolveColors(token.value, light)
      const darkValues = token.dark || !overrides.has(token.name) ? resolveColors(token.value, dark) : []
      const lightColors = [...new Set(lightValues.map(({ color }) => color))]
      const darkColors = [...new Set(darkValues.map(({ color }) => color))]
      const colors = [...new Set([...lightColors, ...darkColors])]
      const role = token.name.replace(/^--(?:color-)?/, '')
      const scope = colorScope(token) ?? (componentPrefixes.some((prefix) => role === prefix || role.startsWith(prefix + '-'))
        ? 'Component' : aliases.has(token.name) || token.name.startsWith('--color-') ? 'Semantic' : undefined)
      return { ...token, colors, lightColors, darkColors, lightValues, darkValues, category: tokenView(token, colors[0]), scope }
    })
  }, [tokens])
  const categoryTokens = catalog?.filter((token) => token.category === view
    && !(view === 'colors' && token.name.startsWith('--color-') && token.value === `var(--primitive-${token.name.slice(8)})`))
  const primitiveColors = new Map<string, string>()
  for (const token of catalog ?? []) {
    if (token.scope === 'Primitive' && isColor(token.value) && (!token.dark || !primitiveColors.has(token.name))) {
      primitiveColors.set(token.name, token.value)
    }
  }
  const primitives = [...primitiveColors.keys()].sort(primitiveOrder.compare)
  const selectedPrimitive = colorReference.exec(value)?.[1]
  const editingOpacity = editing ? colorOpacity(editing.value) : undefined
  const selectedColor = catalog?.find((token) => token.name === selectedPrimitive && token.dark === editing?.dark)?.value
    ?? (selectedPrimitive ? primitiveColors.get(selectedPrimitive) : undefined)
  const originalPrimitive = editing && colorReference.exec(editing.value)?.[1]
  const shown = categoryTokens?.filter((token) => (view !== 'colors' || search || token.scope === scope)
    && `${token.name} ${token.value} ${token.path}`.toLowerCase().includes(search))
  if (view === 'colors') {
    shown?.sort((a, b) => (a.scope ? colorScopes.indexOf(a.scope) : colorScopes.length)
      - (b.scope ? colorScopes.indexOf(b.scope) : colorScopes.length)
      || (a.scope === 'Semantic' && b.scope === 'Semantic'
        ? semanticColorRank(a.name) - semanticColorRank(b.name) : 0))
  }
  const bySource = new Map<string, NonNullable<typeof shown>>()
  for (const token of categoryTokens ?? []) {
    const key = JSON.stringify([token.path, token.name])
    const peers = bySource.get(key) ?? []
    peers.push(token)
    bySource.set(key, peers)
  }
  const rows = (shown ?? []).flatMap((token) => {
    const peers = bySource.get(JSON.stringify([token.path, token.name]))
    const pair = view === 'colors' && peers?.length === 2 && peers[0].dark !== peers[1].dark ? peers : undefined
    const lightPeer = pair?.find((entry) => !entry.dark)
    if (token.dark && lightPeer && shown?.includes(lightPeer)) return []
    const light = lightPeer ?? (!token.dark ? token : undefined)
    const dark = pair?.find((entry) => entry.dark) ?? (token.dark || token.darkColors.length ? token : undefined)
    return [{ token, light, dark }]
  })
  const paletteView = view === 'colors' && scope === 'Primitive'
  const themeColumns = view === 'colors' && !paletteView
  const palette = new Map<string, NonNullable<typeof shown>>()
  if (paletteView) {
    for (const { light, dark } of rows) {
      for (const [source, colors] of [[light, light?.lightColors], [dark, dark?.darkColors]] as const) {
        if (source?.scope !== 'Primitive') continue
        for (const color of colors ?? []) {
          const sources = palette.get(color) ?? []
          if (!sources.includes(source)) sources.push(source)
          palette.set(color, sources)
        }
      }
    }
  }
  function reviewedValue(token: ConnectedToken) {
    const reviewed = reviewedColor
    return reviewed?.repositoryId === connection.id && reviewed.token.path === token.path
      && reviewed.token.name === token.name && reviewed.token.value === token.value
      && reviewed.token.dark === token.dark ? reviewed.value : undefined
  }
  function themeValue(token: NonNullable<typeof shown>[number], theme: 'Light' | 'Dark') {
    const { name, value: original, colors } = token
    const role = name.startsWith('--color-') ? `--${name.slice(8)}` : undefined
    const declarations = role && original === `var(${role})` ? catalog?.filter((entry) => entry.name === role) : undefined
    const override = theme === 'Dark' ? declarations?.filter((entry) => entry.dark) : undefined
    const backing = override?.length ? override : declarations?.filter((entry) => !entry.dark)
    const target = backing?.length === 1 && isDirectColor(backing[0].value) ? backing[0] : token
    const staged = saved?.token === target ? saved.draft.values[0] : reviewedValue(target)
    const stagedPrimitive = staged && catalog?.find(({ name, scope }) => scope === 'Primitive' && colorReference.exec(staged)?.[1] === name)
    const themeColors = theme === 'Light' ? token.lightColors : token.darkColors
    const swatches = staged && isColor(staged) ? [staged]
      : stagedPrimitive && staged ? stagedPrimitive.colors.map((color) => staged.replace(/var\([^)]+\)/, color)) : themeColors
    const editable = isDirectColor(target.value) || Boolean(primitives.length && colors.length && colorReference.test(target.value))
    const resolved = theme === 'Light' ? token.lightValues : token.darkValues
    const primitiveNames = stagedPrimitive ? [stagedPrimitive.name]
      : staged ? [] : [...new Set(resolved.flatMap(({ primitive }) => primitive ? [primitive] : []))]
    const referencedToken = colorReference.exec(staged ?? original)?.[1]
    const description = token.scope !== 'Primitive' && primitiveNames.length
      ? primitiveNames.join(', ') : referencedToken ?? (swatches.length ? swatches.join(', ') : staged ?? original)
    const percentages = [...new Set(swatches.flatMap((swatch) => {
      const opacity = colorOpacity(swatch)
      return opacity === undefined ? [] : [opacity + '%']
    }))]
    const opacityLabel = percentages.length ? ' · ' + percentages.join(', ') : ''
    const content = <>
      {swatches.map((color) => <TokenSwatch key={color} color={color} />)}
      <code className="break-all text-neutral-500 dark:text-muted-foreground">
        {description.startsWith('--') ? description.split(', ').map((reference, index) => (
          <span key={reference}>{index > 0 && ', '}<TokenName name={reference} /></span>
        )) : description}{opacityLabel}
      </code>
    </>
    return editable
      ? <Button variant="ghost" className="h-auto max-w-full justify-start whitespace-normal px-2 py-1 text-left font-mono text-small-regular active:not-aria-[haspopup]:scale-99 motion-reduce:active:not-aria-[haspopup]:scale-100 motion-reduce:transition-none"
          title={staged ?? original} aria-label={`Edit ${name} (${theme}): ${description}${opacityLabel}`}
          disabled={busy || Boolean(saved)} onClick={() => {
            setEditing(target); setValue(target.value); setOpacity(String(colorOpacity(target.value) ?? '')); setError('')
          }}>{content}</Button>
      : <div className="flex items-center gap-2 px-2 py-2" title={staged ?? original}>{content}</div>
  }
  return (
    <section className="flex flex-col gap-2" aria-label="Source tokens">
      {view !== 'colors' && (
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="px-2 text-base-medium">{view === 'spacing' ? 'Spacing tokens' : 'Other tokens'}</h3>
          {searchField}
        </div>
      )}
      {error && !editing && <p role="alert" className="text-destructive">{error}</p>}
      {(notice || reviewedColor && tokens?.some(token => reviewedValue(token) !== undefined)) && (
        <p role="status" className="text-muted-foreground">{notice || `Showing the saved value from review branch ${reviewedColor?.branch}.`}</p>
      )}
      {view === 'colors' && saved && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-2">
          <p className="min-w-0 flex-1 break-words text-small-regular">
            <code>{saved.token.name}</code> · {saved.draft.before[0]} → {saved.draft.values[0]}
          </p>
          <Button variant="ghost" disabled={busy} onClick={() => setSaved(undefined)}>Discard</Button>
          <Button disabled={busy} onClick={() => void submit(true)}>Apply to review branch</Button>
        </div>
      )}
      {!tokens && !error && <p role="status">Loading tokens…</p>}
      {categoryTokens?.length === 0 && <p>No tokens in this category were found in the approved CSS files.</p>}
      {categoryTokens?.length && (paletteView ? palette.size === 0 : shown?.length === 0) ? <p>No matching tokens.</p> : null}
      {(paletteView ? palette.size > 0 : Boolean(shown?.length)) && (
        <div className="overflow-x-auto rounded-lg bg-card">
          <table className="w-full text-left text-small-regular">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>{(themeColumns ? ['Token', 'Light', 'Dark'] : ['Token', 'Value']).map((label) =>
                <th key={label} scope="col" className={view === 'colors' && label !== 'Token' ? 'px-2 py-2 font-medium' : 'px-4 py-2 font-medium'}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {paletteView ? [...palette].map(([color, sources]) => {
                const target = sources.length === 1 && isDirectColor(sources[0].value) ? sources[0] : undefined
                const staged = target ? saved?.token === target ? saved.draft.values[0] : reviewedValue(target) : undefined
                const displayed = staged && isColor(staged) ? staged : color
                const names = [...new Set(sources.map(({ name }) => name))].join(', ')
                const content = <><TokenSwatch color={displayed} /><code className="break-all text-neutral-500 dark:text-muted-foreground">{displayed}</code></>
                return <tr key={color} className="font-mono">
                  <th scope="row" className="px-4 py-2 font-normal">{names.split(', ').map((name, index) => (
                    <span key={name}>{index > 0 && ', '}<TokenName name={name} /></span>
                  ))}</th>
                  <td className="p-0">{target ? (
                    <Button variant="ghost" className="h-auto max-w-full justify-start whitespace-normal px-2 py-1 text-left font-mono text-small-regular"
                      aria-label={`Edit ${names}: ${displayed}`} disabled={busy || Boolean(saved)}
                      onClick={() => { setEditing(target); setValue(target.value); setError('') }}>{content}</Button>
                  ) : <div className="flex items-center gap-2 px-2 py-2">{content}</div>}</td>
                </tr>
              }) : rows.map(({ token, light, dark }, index) => (
                  <tr key={`${token.path}:${token.name}:${index}`} className="font-mono">
                    <th scope="row" className="px-4 py-2 font-normal"><TokenName name={token.name} /></th>
                    {themeColumns ? <>
                      <td className="p-0">{light && themeValue(light, 'Light')}</td>
                      <td className="p-0">{dark && themeValue(dark, 'Dark')}</td>
                    </> : <td className="px-4 py-2"><code className="break-all">{token.value}</code></td>}
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <StyleEditDialog name={editing?.name}
        description={editing && isDirectColor(editing.value) && colorScope(editing) !== 'Primitive' ? 'Save creates a primitive and links this token to it for review.'
          : editing && editing.colors.length > 1 ? 'This token currently follows different colors by theme. Choosing a primitive here sets one color across themes.'
          : 'Save this color change for review.'}
        busy={busy} error={error} canSave={Boolean(editedValue.trim() && editedValue.trim() !== editing?.value)}
        close={() => { setEditing(undefined); setError('') }} save={() => void submit(false)}>
        {editing && (isDirectColor(editing.value) ? (
          <label className="flex flex-col gap-1 text-small-regular">
            Color value
            <Input disabled={busy} value={value} onChange={(event) => setValue(event.target.value)} />
          </label>
        ) : (
          <div className="flex flex-col gap-4 text-small-regular">
            <div className="flex flex-col gap-2">
            <span>Primitive</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" disabled={busy} className="w-full justify-between" aria-label={`Primitive: ${selectedPrimitive ?? value}`}>
                  <TokenSelectorLabel name={selectedPrimitive ?? value} color={selectedPrimitive ? primitiveColors.get(selectedPrimitive) : undefined} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuRadioGroup value={value} onValueChange={setValue}>
                  {(!originalPrimitive || !primitiveColors.has(originalPrimitive)) && <DropdownMenuRadioItem value={editing.value}>
                    <TokenSwatch color={originalPrimitive ? primitiveColors.get(originalPrimitive) : undefined} />
                    {originalPrimitive ?? editing.value}
                  </DropdownMenuRadioItem>}
                  {primitives.map((primitive) =>
                    <DropdownMenuRadioItem key={primitive} value={primitive === originalPrimitive ? editing.value : editing.value.replace(/var\([^)]+\)/, `var(${primitive})`)}>
                      <TokenSwatch color={primitiveColors.get(primitive)} />
                      {primitive}
                    </DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            </div>
            {editingOpacity !== undefined && (
              <>
              <label className="flex flex-col gap-2">
                Opacity (%)
                <Input type="number" min={0} max={100} step="any" disabled={busy} value={opacity}
                  onChange={(event) => setOpacity(event.target.value)} />
              </label>
                <span className="flex items-center gap-2">
                  <TokenSwatch color={selectedColor && editedValue ? editedValue.replace(/var\([^)]+\)/, selectedColor) : undefined} />
                  Preview
                </span>
              </>
            )}
          </div>
        ))}
      </StyleEditDialog>
    </section>
  )
}

function ConnectedStyles({ connection }: { connection: RepositoryConnection }) {
  const [view, setView] = useState<TokenView | 'typography'>('colors')
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<ColorScope>('Semantic')
  const searchField = <div className="ml-auto w-full max-w-64"><SourceSearchInput label="Search styles" query={query} onChange={setQuery} /></div>
  return (
    <>
      <ToggleGroup aria-label="Styles categories" type="single" className={underlinedOptions} value={view} onValueChange={(value) => {
        if (value === 'colors' || value === 'typography' || value === 'spacing' || value === 'other') setView(value)
      }}>
        {[['colors', 'Color'], ['typography', 'Typography'], ['spacing', 'Spacing'], ['other', 'Other']].map(([id, label]) => (
          <ToggleGroupItem key={id} value={id} className={underlinedOption}>
            <UnderlinedOptionLabel>{label}</UnderlinedOptionLabel>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {view === 'colors' && (
        <div className="flex flex-wrap items-center gap-2 py-2">
        <ToggleGroup aria-label="Color scope" type="single" value={scope} onValueChange={(value) => {
          const next = colorScopes.find((item) => item === value)
          if (next) setScope(next)
        }} variant="outline" size="default" spacing={2} className="max-w-full flex-wrap gap-2">
          {colorChips.map((item) => (
            <ToggleGroupItem key={item} value={item} className="rounded-full data-[state=on]:border-transparent data-[state=on]:bg-muted-strong data-[state=on]:text-foreground">{item}</ToggleGroupItem>
          ))}
        </ToggleGroup>
          {searchField}
        </div>
      )}
      <div hidden={view === 'typography'}><ConnectedTokenList connection={connection} view={view === 'typography' ? 'colors' : view} query={query} scope={scope} searchField={searchField} /></div>
      <div hidden={view !== 'typography'}><ConnectedTypography connection={connection} query={query} searchField={searchField} /></div>
    </>
  )
}

export function Styles() {
  useEffect(() => {
    document.addEventListener('copy', copyTokenNames)
    return () => document.removeEventListener('copy', copyTokenNames)
  }, [])
  const [connection, setConnection] = useState(() => readConnectedRepository()?.connection)
  return (
    <div className="min-h-dvh bg-card dark:bg-background">
      <HomeHeader page="styles" connected={Boolean(connection)}
        actions={connection && <RepositoryActions onConnected={setConnection} showPicker={false} />} />
      <main className="flex w-full flex-col gap-4 px-4 pb-8 sm:px-8">
        {connection
          ? <ConnectedStyles key={connection.id + connection.createdAt} connection={connection} />
          : <HomeEmptyState><RepositoryActions onConnected={setConnection} showPicker={false} /></HomeEmptyState>}
      </main>
    </div>
  )
}
