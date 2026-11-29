import { useState, useSyncExternalStore, type ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { useFilmFrame } from '@/film/frame'
import buttonSource from '@/components/ui/button.tsx?raw'
import inputSource from '@/components/ui/input.tsx?raw'
import cardSource from './visual-value-controls.tsx?raw'
import css from '@/index.css?raw'
import presentation from '@/design-system/visual-editor.json'
import { useTheme } from '@/lab/hooks'
import { codeDiff, discover, draftPath, paths, replaceValues, variantBranches, type Edits, type Layer } from '@/canon/visual-source'
import { VisualValueControls } from './visual-value-controls'

const layers = Object.keys(paths) as Layer[]
const sources = { Button: buttonSource, Input: inputSource, Card: cardSource }
const slots = { Button: discover(buttonSource, css), Input: discover(inputSource, css), Card: discover(cardSource, css) }
const contextLabels: Record<string, string> = {
  dark: 'Dark mode', hover: 'Hover', 'focus-visible': 'Keyboard focus',
  active: 'Pressed', disabled: 'Disabled', 'aria-invalid': 'Invalid', md: 'Medium screens',
}

const variants = variantBranches(buttonSource, 'variant')
const sizes = variantBranches(buttonSource, 'size')
const knownSizes = new Set(sizes.map(({ name }) => name))
const sizeGroups = presentation.buttonSizeGroups.map(({ label, options }) => ({
  label, options: Object.entries(options).filter(([name]) => knownSizes.has(name)),
}))
const groupedSizes = new Set(sizeGroups.flatMap((group) => group.options.map(([name]) => name)))
const stateOf = (context: string) => context.split(':').filter((part) => part && part !== 'dark' && part !== 'md').join(':')
const mediumQuery = '(min-width: 48rem)'
function subscribeMedium(notify: () => void) {
  const query = matchMedia(mediumQuery)
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}
const optionLabel = (name: string) => name.split(':').map((part) => contextLabels[part] ?? (part.charAt(0).toUpperCase() + part.slice(1))).join(', ')
const selectStyle = 'h-8 w-full min-w-0 rounded-md bg-background [&_option]:gap-0'
type PreviewProps = NonNullable<ComponentProps<typeof VisualValueControls>>

export function VisualValueWorkbench() {
  const film = useFilmFrame()
  if (film || !import.meta.env.DEV) return <VisualValueControls />
  return <Editor />
}

function Editor() {
  const [layer, setLayer] = useState<Layer>('Button')
  const [variant, setVariant] = useState<NonNullable<PreviewProps['variant']>>('default')
  const [size, setSize] = useState<NonNullable<PreviewProps['size']>>('default')
  const [state, setState] = useState('')
  const { dark } = useTheme()
  const medium = useSyncExternalStore(subscribeMedium, () => matchMedia(mediumQuery).matches)
  const [selected, setSelected] = useState('')
  const [snapshot, setSnapshot] = useState<{ edits: Edits; Preview: typeof VisualValueControls }>({
    edits: {}, Preview: VisualValueControls,
  })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const { edits, Preview } = snapshot
  const scoped = slots[layer].filter((slot) =>
    (!slot.variant || slot.variant === variant) && (!slot.size || slot.size === size)
    && (dark || !slot.context.includes('dark:')) && (medium || !slot.context.includes('md:')))
  const states = [...new Set(scoped.map((slot) => stateOf(slot.context)).filter(Boolean))]
  const activeState = states.includes(state) ? state : ''
  const properties = new Map<string, (typeof scoped)[number]>()
  const rank = (slot: (typeof scoped)[number]) =>
    Number(Boolean(stateOf(slot.context))) * 8 + Number(slot.context.includes('dark:')) * 4
    + Number(Boolean(slot.variant)) * 2 + Number(Boolean(slot.size)) + Number(slot.context.includes('md:')) * 4
  for (const slot of scoped) {
    const context = stateOf(slot.context)
    if (context && context !== activeState) continue
    const previous = properties.get(slot.label)
    if (!previous || rank(slot) >= rank(previous)) properties.set(slot.label, slot)
  }
  const control = properties.get(selected) ?? properties.values().next().value
  const inherited = Boolean(control && activeState && !stateOf(control.context))
  const key = control ? layer + '/' + control.id : ''
  const current = edits[key] ?? control?.original ?? ''
  const borderOff = control?.borderOff ?? ''
  const valueLabel = borderOff ? 'Border color' : control?.label
  const borderEnabled = !borderOff || !current.endsWith(borderOff)
  const currentColor = borderEnabled ? current : current.slice(0, -borderOff.length)
  const [color, opacity] = currentColor.split('/')
  const choices = control?.opacity === null ? control.choices : control?.colorChoices ?? []
  const selectedValue = control?.opacity === null ? currentColor : color

  async function edit(value: string) {
    if (!control || inherited) return
    setBusy(true)
    setMessage('')
    const next = { ...edits }
    if (value === control.original) delete next[key]
    else next[key] = value
    try {
      const query = new URLSearchParams({ visual: '1', ...next })
      const module = await import(/* @vite-ignore */ `/${draftPath}?${query}`)
      setSnapshot({ edits: next, Preview: module.VisualValueControls })
    } catch {
      setMessage('Preview failed. Reload the draft and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function copy(code: boolean) {
    try {
      const lines = layers.flatMap((name) => {
        const changes = slots[name].flatMap((slot) => {
          const value = edits[name + '/' + slot.id]
          return value ? [[slot.id, value] as const] : []
        })
        if (!changes.length) return []
        if (!code) return changes.map(([id, value]) => `${paths[name]}: ${id.slice(id.indexOf(':') + 1)} → ${value}`)
        return [codeDiff(paths[name], sources[name], replaceValues(sources[name], css, Object.fromEntries(changes)))]
      })
      await navigator.clipboard.writeText(lines.join('\n'))
      setMessage(code ? 'Code copied' : 'Parameters copied')
    } catch {
      setMessage('Copy failed. Make sure that clipboard access is enabled.')
    }
  }

  return (
    <div className="grid h-full w-full grid-cols-[auto_1fr] items-center gap-4">
      <section aria-label="Visual values" className="grid max-h-full min-w-0 gap-2 overflow-y-auto rounded-[calc(var(--spacing)*6)] bg-card p-6 shadow-floating">
        <label className="grid gap-2 text-sm">
          Layer
          <select aria-label="Layer" className={selectStyle} value={layer} onChange={(event) => { setLayer(event.target.value as Layer); setSelected(''); setState('') }}>
            {layers.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        {layer === 'Button' && <div className="grid grid-cols-2 gap-2">
          <label className="grid gap-2 text-sm">Variant
            <select className={selectStyle} value={variant} onChange={(event) => { setVariant(event.target.value as typeof variant); setState('') }}>
              {variants.map(({ name }) => <option key={name} value={name}>{optionLabel(name)}</option>)}
            </select>
          </label>
          <label className="grid gap-2 text-sm">Size
            <select aria-label="Size" className={selectStyle} value={size} onChange={(event) => { setSize(event.target.value as typeof size); setState('') }}>
              {sizeGroups.filter((group) => group.options.length).map(({ label, options }) => (
                <optgroup key={label} label={label}>
                  {options.map(([name, title]) => <option key={name} value={name}>{title}</option>)}
                </optgroup>
              ))}
              {sizes.filter(({ name }) => !groupedSizes.has(name)).map(({ name }) => <option key={name} value={name}>{optionLabel(name)}</option>)}
            </select>
          </label>
        </div>}
        {states.length > 0 && <label className="grid gap-2 text-sm">State
          <select className={selectStyle} value={activeState} onChange={(event) => setState(event.target.value)}>
            <option value="">Default</option>
            {states.map((name) => <option key={name} value={name}>{optionLabel(name)}</option>)}
          </select>
        </label>}
        {control ? <>
        <label className="grid gap-2 text-sm">
          Property
          <select aria-label="Property" className="h-8 w-48 rounded-md bg-background [&>option]:gap-0" value={control.label} onChange={(event) => setSelected(event.target.value)}>
            {[...properties].map(([label, slot]) =>
              <option key={label} value={label}>{edits[layer + '/' + slot.id] ? '• ' : ''}{label}</option>)}
          </select>
        </label>
        {borderOff && <label className="flex items-center gap-2 text-sm">
          <input aria-label="Border" type="checkbox" checked={borderEnabled} disabled={busy || inherited}
            onChange={(event) => void edit(currentColor + (event.target.checked ? '' : borderOff))} />
          Border
        </label>}
        <label className="grid gap-2 text-sm">
          {valueLabel}
          <select aria-label={valueLabel} className="h-8 w-48 rounded-md bg-background [&>option]:gap-0" disabled={busy || inherited || !borderEnabled} value={control.opacity === null ? currentColor : color} onChange={(event) => void edit(event.target.value + (opacity ? '/' + opacity : ''))}>
            {!choices.includes(selectedValue) && <option value={selectedValue} disabled>{selectedValue} (current)</option>}
            {choices.map((value) => <option key={value} value={value}>{borderOff ? optionLabel(value.split(':').at(-1)!.replace(/^border-/, '').split('/')[0]) : value}</option>)}
          </select>
        </label>
        {control.opacity !== null && <label className="grid gap-2 text-sm">
          Opacity
          <select aria-label="Opacity" className="h-8 rounded-md bg-background [&>option]:gap-0" value={opacity} disabled={busy || inherited || !borderEnabled} onChange={(event) => void edit(color + '/' + event.target.value)}>
            {Array.from({ length: 21 }, (_, index) => index * 5).map((value) => <option key={value} value={value}>{value}%</option>)}
          </select>
        </label>}
        <p className="text-xs text-muted-foreground">{paths[layer].split('/').at(-1)}</p>
        {inherited && <Button variant="outline" onClick={() => setState('')}>Edit default value</Button>}
        <Button variant="outline" disabled={busy || inherited || !edits[key]} onClick={() => void edit(control.original)}>Reset</Button>
        </> : <p className="text-xs text-muted-foreground">No supported visual properties.</p>}
        <Button variant="outline" disabled={busy || !Object.keys(edits).length} onClick={() => void copy(false)}>Copy parameters</Button>
        <Button disabled={busy || !Object.keys(edits).length} onClick={() => void copy(true)}>Copy code</Button>
        <p role="status" className="text-xs text-muted-foreground">{message}</p>
      </section>
      <Preview variant={variant} size={size} state={activeState} target={layer} />
    </div>
  )
}
