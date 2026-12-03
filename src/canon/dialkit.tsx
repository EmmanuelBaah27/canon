import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useDialKitController, type DialConfig } from 'dialkit'
import type { DerivedControl } from '../../packages/runtime/src/control-derivation'
import type { VisualControl } from './visual-source'
import { controlValue, dialConfig, propertyGroup } from './dialkit-model'
import { borderControls, borderVisibleByDefault, borderProposalName, colorOpacity, primitiveBorderTrial, sourceColorOpacity, type BorderEvidence } from './visual-editors'

const colorGroups = ['Border', 'Background', 'Text', 'Icon'] as const
const literalSourceColor = /^(black|white|transparent)$/
const familyOf = (color: string) => color.replace(/^primitive-/, '').replace(/-\d+$/, '')
const borderFieldKeys = { borderVisible: 'visible', borderWidth: 'width', borderColor: 'color' } as const
const visualKey = (label: string) => (label === 'Transition duration' ? 'Duration' : label === 'Icon size' ? 'Size' : label).replace(/ (.)/g, (_, next: string) => next.toUpperCase()).replace(/^./, (first) => first.toLowerCase())
const objectGroup = (value: unknown) => value && typeof value === 'object' ? value as Record<string, unknown> : {}
const visualControlGroup = (control: VisualControl) => control.label === 'Elevation' ? 'Elevation' : visualGroup(control.group)
const shadowOff = (value: string) => value.replace(/shadow-[\w-]+$/, 'shadow-none')
const visualGroup = (group: VisualControl['group']) => group === 'Appearance' ? 'Surface' : group
const sourceColorProperty = (property: typeof colorGroups[number], iconInheritsText: boolean) =>
  property === 'Icon' && iconInheritsText ? 'Text' : property
const colorGroup = (property: typeof colorGroups[number]) => property === 'Text' ? 'Typography' : property

function currentColorFamily(token: string | undefined, primitives: Record<string, string> | undefined, useHostTokens: boolean, themeColors?: Record<string, string>) {
  const name = token?.split('/')[0] ?? ''
  const family = familyOf(name)
  if (primitives && Object.hasOwn(primitives, name)) return family
  if (!primitives || !/^[a-z][\w-]*$/.test(name)) return 'gray'
  const style = useHostTokens ? getComputedStyle(document.documentElement) : undefined
  const value = themeColors?.[name] ?? (style?.getPropertyValue(`--color-${name}`) || style?.getPropertyValue(`--${name}`) || '')
  const parseHue = (color: string) => /^oklch\([\d.%]+\s+([\d.]+)\s+([\d.]+)/.exec(color.trim())
  const current = parseHue(value)
  if (!current || Number(current[1]) < 0.03) return 'gray'
  const chroma = Number(current[1])
  let closest = 'gray'
  let distance = Infinity
  for (const [shade, color] of Object.entries(primitives)) {
    if (!shade.endsWith('-500')) continue
    const parsed = parseHue(color)
    if (!parsed || Number(parsed[1]) < 0.03) continue
    const hueDifference = (Number(current[2]) - Number(parsed[2])) * Math.PI / 180
    const candidateChroma = Number(parsed[1])
    // Compare hue and saturation so a vivid blue does not match a near-gray slate.
    const difference = chroma ** 2 + candidateChroma ** 2 - 2 * chroma * candidateChroma * Math.cos(hueDifference)
    if (difference >= distance) continue
    closest = familyOf(shade)
    distance = difference
  }
  return closest
}

export function SourceDialkit({ draftId, name, title = name, controls, border, visualControls, initialValues, controlled = false, useHostTokens = !controlled, iconInheritsText = false, steppedBorderWidth = false, onChange }: { draftId: string; name: string; title?: string; controls: DerivedControl[]; border?: BorderEvidence; visualControls?: readonly VisualControl[]; initialValues?: Record<string, unknown>; controlled?: boolean; useHostTokens?: boolean; iconInheritsText?: boolean; steppedBorderWidth?: boolean; onChange: (values: Record<string, unknown>) => void }) {
  const [saved] = useState(() => initialValues ?? {})
  const [borderVisible, setBorderVisible] = useState(() => typeof saved.borderVisible === 'boolean' ? saved.borderVisible : borderVisibleByDefault(border?.original, border?.width))
  const transparentBorder = Boolean(border?.original && !borderVisibleByDefault(border.original))
  const currentColors = useMemo(() => ({
    Border: transparentBorder && borderVisible ? border?.enabledColor ?? 'current' : border?.original?.slice(7),
    ...border?.colors,
  }), [border, borderVisible, transparentBorder])
  const defaults = useMemo(() => Object.fromEntries(colorGroups.map((property) => {
    const shade = saved[`try${sourceColorProperty(property, iconInheritsText)}Color`]
    const initial = typeof shade === 'string' && shade !== 'current' ? familyOf(shade)
      : currentColorFamily(currentColors[property], border?.primitives, useHostTokens, border?.themeColors)
    const families = Object.keys(border?.primitives ?? {}).map(familyOf).sort()
    return [property, families.includes(initial) ? initial : families[0]]
  })), [border, currentColors, iconInheritsText, saved, useHostTokens])
  const [families, setFamilies] = useState<Record<string, string>>({})
  const groups = useMemo(() => colorGroups.flatMap((property) => {
    const current = currentColors[property]
    if (!current) return []
    const shades = Object.entries(border?.primitives ?? {}).filter(([color]) => border?.semanticPalette ? color !== current.split('/')[0] : familyOf(color) === (families[property] ?? defaults[property]))
    return [{ property, current, shades }]
  }), [border, currentColors, defaults, families])
  const widthStops = useMemo(() => steppedBorderWidth && border?.original
    ? [...(borderControls(border).find(({ id }) => id === 'borderWidth')?.options ?? [])].sort((a, b) => Number(a) - Number(b))
    : [], [border, steppedBorderWidth])
  const config = useMemo<DialConfig>(() => {
    const borderFields = border?.original ? borderControls(border).map((control) => ({
      ...control, defaultValue: typeof saved[control.id] === typeof control.defaultValue
        ? saved[control.id] as DerivedControl['defaultValue'] : control.defaultValue,
    })) : []
    const base = Object.fromEntries(borderFields.map((control) => [borderFieldKeys[control.id as keyof typeof borderFieldKeys], controlValue(control)]))
    if (widthStops.length > 1) {
      const current = String(saved.borderWidth ?? (border?.width || 1))
      base.width = [Math.max(0, widthStops.indexOf(current)), 0, widthStops.length - 1, 1]
    }
    const familyOptions = [...new Set(Object.keys(border?.primitives ?? {}).map(familyOf))].sort()
    const result = dialConfig(controls.map((control) => {
      const value = saved[control.id]
      return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
        ? { ...control, defaultValue: value }
        : control
    }))
    if (border?.original && !border.primitives) result.Border = base
    for (const { property, current, shades } of groups) {
      const sourceProperty = sourceColorProperty(property, iconInheritsText)
      const shade = saved[`try${sourceProperty}Color`]
      result[colorGroup(property)] = {
        ...(property === 'Border' ? base : {}),
        ...(familyOptions.length && !border?.semanticPalette ? { colorFamily: { type: 'select' as const, default: familyOptions.includes(defaults[property]) ? defaults[property] : familyOptions[0], options: familyOptions } } : {}),
        shade: { type: 'select', default: typeof shade === 'string' && shades.some(([choice]) => choice === shade) ? shade : 'current',
          options: [{ value: 'current', label: `Current (${current})` }, ...shades.map(([color]) => color)] },
        opacity: [colorOpacity(saved[`try${sourceProperty}Opacity`]) ?? sourceColorOpacity(current), 0, 100, 1],
        resetOpacity: { type: 'action', label: 'Reset opacity' },
      }
    }
    for (const control of visualControls ?? []) {
      const category = visualControlGroup(control)
      const fields = { ...objectGroup(result[category]) } as DialConfig
      const choices = [...new Set([control.original, ...control.choices])]
      const previous = objectGroup(saved.visualSlots)[control.id]
      if (control.label === 'Opacity') {
        const current = typeof previous === 'string' && choices.includes(previous) ? previous : control.original
        fields.opacity = [sourceColorOpacity(current), 0, 100, 5]
        fields.resetOpacity = { type: 'action', label: 'Reset opacity' }
        result[category] = fields
        continue
      }
      if (control.label === 'Elevation') {
        const off = shadowOff(control.original)
        const shadows = choices.filter((value) => value !== off)
        if (!shadows.length) continue
        const remembered = objectGroup(saved.visualEnabledValues)[control.id]
        const applied = typeof previous === 'string' ? previous : control.original
        result[category] = {
          visible: applied !== off,
          shadow: { type: 'select', options: shadows, default: shadows.find((shadow) => shadow === applied || applied === off && shadow === remembered) ?? shadows[0] },
        }
        continue
      }
      const options = control.label === 'Focus ring width'
        ? choices.map((value) => ({ value, label: `${value.slice(value.lastIndexOf('-') + 1)} px` }))
        : control.label === 'Transition duration'
          ? choices.map((value) => {
              const duration = value.split('duration-').at(-1) ?? value
              return { value, label: /^\d+$/.test(duration) ? `${duration} ms` : duration.replace(/^./, (first) => first.toUpperCase()) }
            })
        : control.label === 'Icon size'
          ? choices.map((value) => ({ value, label: value.slice(value.lastIndexOf(':') + 1) }))
          : choices
      const field = { type: 'select' as const, default: typeof previous === 'string' && choices.includes(previous) ? previous : control.original, options }
      fields[visualKey(control.label)] = field
      result[category] = fields
    }
    return result
  }, [border, controls, defaults, groups, iconInheritsText, saved, visualControls, widthStops])
  const panelId = `source-${draftId}${border?.primitives ? '-border-trials-v3' : '-groups-v2'}`
  const { values, setValue } = useDialKitController(title, config, {
    id: controlled ? undefined : panelId,
    persist: controlled ? undefined : { storage: 'sessionStorage' },
    onAction: (action) => {
      const group = groups.find(({ property }) => action === `${colorGroup(property)}.resetOpacity`)
      if (group) setValue(`${colorGroup(group.property)}.opacity`, sourceColorOpacity(group.current))
      else if (action === 'Background.resetOpacity') {
        const opacity = visualControls?.find(({ label }) => label === 'Opacity')
        if (opacity) setValue('Background.opacity', sourceColorOpacity(opacity.original))
      }
    },
  })
  const hiddenSections = Object.keys(config).filter((group) =>
    typeof objectGroup(config[group]).visible === 'boolean' && objectGroup(values[group]).visible === false).join(',')
  useLayoutEffect(() => {
    // DialKit renders config groups as open folders. The workbench presents them as headings.
    const headings = new Set<HTMLElement>()
    const sections = new Set<Element>()
    const update = () => {
      const selectors = '.workbench-tuning .dialkit-folder-root, body:has([data-workbench-panels]) > .dialkit-root[data-mode="popover"] .dialkit-folder-root'
      for (const panel of document.querySelectorAll(selectors)) {
        const titleElement = panel.querySelector(':scope > .dialkit-panel-header .dialkit-folder-title-root')
        if (titleElement?.textContent !== title) continue
        for (const heading of panel.querySelectorAll<HTMLElement>('.dialkit-folder:not(.dialkit-folder-root) > .dialkit-folder-header > .dialkit-folder-header-top')) {
          const group = heading.getAttribute('aria-label') ?? ''
          if (!Object.hasOwn(config, group)) continue
          const section = heading.closest('.dialkit-folder')
          if (section) {
            section.toggleAttribute('data-canon-property-off', hiddenSections.split(',').includes(group))
            const rows = section.querySelectorAll('.dialkit-labeled-control')
            for (const row of rows) {
              if (row.querySelector('.dialkit-labeled-control-label')?.textContent?.trim() === 'Visible') {
                row.setAttribute('data-canon-visibility-toggle', '')
              }
            }
            sections.add(section)
          }
          heading.setAttribute('data-canon-section-heading', '')
          heading.setAttribute('role', 'heading')
          heading.setAttribute('aria-level', '3')
          heading.removeAttribute('aria-expanded')
          heading.removeAttribute('tabindex')
          headings.add(heading)
        }
      }
    }
    const observer = new MutationObserver(update)
    observer.observe(document.body, { childList: true, subtree: true })
    update()
    return () => {
      observer.disconnect()
      for (const section of sections) section.removeAttribute('data-canon-property-off')
      for (const heading of headings) {
        heading.removeAttribute('data-canon-section-heading')
        heading.setAttribute('role', 'button')
        heading.setAttribute('aria-expanded', 'true')
        heading.tabIndex = 0
        heading.removeAttribute('aria-level')
      }
    }
  }, [config, hiddenSections, title])
  const background = objectGroup(values.Background)
  const opacity = background.opacity
  const backgroundShade = background.shade
  useLayoutEffect(() => {
    const panel = document.querySelector('.workbench-tuning')
    if (!panel) return
    const rows = new Set<HTMLElement>()
    const update = () => {
      for (const row of rows) {
        if (!panel.contains(row)) {
          resize.unobserve(row)
          rows.delete(row)
        }
      }
      for (const row of panel.querySelectorAll<HTMLElement>('.dialkit-select-trigger')) {
        if (!rows.has(row)) {
          rows.add(row)
          resize.observe(row)
        }
        const right = row.querySelector<HTMLElement>('.dialkit-select-right')
        const value = right?.querySelector<HTMLElement>('.dialkit-select-value')
        const chevron = right?.querySelector('.dialkit-select-chevron')
        const text = value?.textContent?.trim()
        if (!right || !value || !chevron || !text) continue

        const control = row.querySelector('.dialkit-select-label')?.textContent?.trim().toLowerCase()
        const title = row.closest('.dialkit-folder')?.querySelector('.dialkit-folder-title')?.textContent?.trim()
        const group = groups.find(({ property }) => colorGroup(property) === title)
        if (group && control === 'shade') row.dataset.canonShadeGroup = group.property
        else delete row.dataset.canonShadeGroup
        let swatch: string | undefined
        if (group && border) {
          const selected = text.toLowerCase()
          if (group.property === 'Background' && (control === 'color family' || control === 'shade')) {
            const [sourceToken, sourceOpacity] = group.current.split('/')
            const trial = typeof backgroundShade === 'string' && Object.hasOwn(border.primitives ?? {}, backgroundShade)
            const token = trial ? backgroundShade : sourceToken
            swatch = border.primitives?.[token] ?? border.themeColors?.[token]
            if (!swatch && literalSourceColor.test(token)) swatch = token
            else if (!swatch && useHostTokens && /^[a-z][\w-]*$/.test(token)) swatch = `var(--color-${token}, var(--${token}))`
            const alpha = trial && (opacity === undefined || String(opacity) === sourceOpacity)
              ? undefined : opacity ?? sourceOpacity
            if (swatch && alpha !== undefined && /^\d{1,3}$/.test(String(alpha))) {
              swatch = `color-mix(in oklab, ${swatch} ${alpha}%, transparent)`
            }
          } else if (control === 'color family') {
            swatch = border.primitives?.[`${selected}-500`]
              ?? Object.entries(border.primitives ?? {}).find(([shade]) => familyOf(shade) === selected)?.[1]
          } else if (control?.endsWith('shade')) {
            swatch = border.primitives?.[selected]
            if (selected.startsWith('current')) {
              const [token, opacity] = group.current.split('/')
              swatch = border.primitives?.[token] ?? border.themeColors?.[token]
              if (!swatch && literalSourceColor.test(token)) swatch = token
              else if (!swatch && useHostTokens && /^[a-z][\w-]*$/.test(token)) {
                swatch = `var(--color-${token}, var(--${token}))`
              }
              if (swatch && opacity && /^\d{1,3}$/.test(opacity)) {
                swatch = `color-mix(in oklab, ${swatch} ${opacity}%, transparent)`
              }
            }
          }
        }
        right.toggleAttribute('data-canon-swatch', Boolean(swatch))
        if (swatch) right.style.setProperty('--canon-selected-swatch', swatch)
        else right.style.removeProperty('--canon-selected-swatch')

        const gap = parseFloat(getComputedStyle(right).columnGap) || 0
        const swatchWidth = swatch ? parseFloat(getComputedStyle(right, '::before').width) + gap : 0
        const available = right.clientWidth - chevron.getBoundingClientRect().width - gap - swatchWidth
        const minimumTailWidth = parseFloat(getComputedStyle(value).fontSize) * 2
        const tail = text.length > 4 && available >= minimumTailWidth && value.scrollWidth > available + 1
        if (tail) {
          right.dataset.canonValueTail = text.slice(-4)
          value.title = text
        } else {
          delete right.dataset.canonValueTail
          value.removeAttribute('title')
        }
      }
    }
    const resize = new ResizeObserver(update)
    const changes = new MutationObserver(update)
    changes.observe(panel, { childList: true, characterData: true, subtree: true })
    update()
    return () => {
      resize.disconnect()
      changes.disconnect()
    }
  }, [backgroundShade, border, groups, opacity, useHostTokens])

  useLayoutEffect(() => {
    if (widthStops.length < 2) return
    const panel = document.querySelector('.workbench-tuning')
    if (!panel) return
    const selector = '.dialkit-folder:has(> .dialkit-folder-header [aria-label="Border"]) [role="slider"][aria-label="Width"]'
    const update = () => {
      const slider = panel.querySelector<HTMLElement>(selector)
      const width = widthStops[Number(slider?.getAttribute('aria-valuenow'))]
      if (!slider || width === undefined) return
      const text = `${width} px`
      const label = slider.querySelector<HTMLElement>('.dialkit-slider-value')
      if (label && label.dataset.canonWidthStop !== text) label.dataset.canonWidthStop = text
      if (slider.getAttribute('aria-valuetext') !== text) slider.setAttribute('aria-valuetext', text)
    }
    const stopIndexEditing = (event: Event) => {
      if (!(event instanceof KeyboardEvent) || event.key !== 'Enter' || !(event.target instanceof Element)
        || !event.target.matches(selector)) return
      event.preventDefault()
      event.stopPropagation()
    }
    const observer = new MutationObserver(update)
    observer.observe(panel, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-valuenow', 'aria-valuetext'] })
    panel.addEventListener('keydown', stopIndexEditing, true)
    update()
    return () => {
      observer.disconnect()
      panel.removeEventListener('keydown', stopIndexEditing, true)
    }
  }, [widthStops])
  const previous = useRef('')
  const previousFamilies = useRef<Record<string, string>>({})
  useEffect(() => {
    const borderValues = objectGroup(values.Border)
    const flat = Object.fromEntries(Object.entries(borderFieldKeys).flatMap(([id, key]) =>
      Object.hasOwn(borderValues, key) ? [[id, borderValues[key]]] : []))
    if (widthStops.length > 1 && typeof borderValues.width === 'number') {
      const width = widthStops[borderValues.width]
      if (width !== undefined) flat.borderWidth = width
      else delete flat.borderWidth
    }
    for (const control of controls) {
      const group = objectGroup(values[propertyGroup(control)])
      if (Object.hasOwn(group, control.id)) flat[control.id] = group[control.id]
    }
    if (visualControls?.length) {
      const enabledValues: Record<string, string> = {}
      flat.visualSlots = Object.fromEntries(visualControls.flatMap((control) => {
        const { id, label, original, choices } = control
        const fields = objectGroup(values[visualControlGroup(control)])
        if (label === 'Elevation') {
          if (typeof fields.shadow !== 'string' || ![original, ...choices].includes(fields.shadow)) return []
          if (fields.shadow !== original) enabledValues[id] = fields.shadow
          return [[id, fields.visible === false ? shadowOff(original) : fields.shadow]]
        }
        if (label === 'Opacity' && typeof fields.opacity === 'number') {
          const value = original.split('/')[0] + '/' + fields.opacity
          return value === original || choices.includes(value) ? [[id, value]] : []
        }
        const value = fields[visualKey(label)]
        return typeof value === 'string' && (value === original || choices.includes(value)) ? [[id, value]] : []
      }))
      if (Object.keys(enabledValues).length || Object.hasOwn(saved, 'visualEnabledValues')) flat.visualEnabledValues = enabledValues
    }
    const nextFamilies: Record<string, string> = {}
    const nextVisibility = typeof borderValues.visible === 'boolean' ? borderValues.visible : borderVisible
    const visibilityChanged = nextVisibility !== borderVisible
    if (visibilityChanged) setBorderVisible(nextVisibility)

    for (const { property, current } of groups) {
      const fields = objectGroup(values[colorGroup(property)])
      const shade = fields.shade
      const sourceProperty = sourceColorProperty(property, iconInheritsText)
      const opacity = colorOpacity(fields.opacity)
      flat[`try${sourceProperty}Opacity`] = opacity !== undefined && opacity !== sourceColorOpacity(current) ? opacity : null
      if (border?.semanticPalette) {
        flat[`try${sourceProperty}Color`] = primitiveBorderTrial(border, shade) ? shade : 'current'
        flat[`${sourceProperty.toLowerCase()}Proposal`] = null
        continue
      }
      const followsBorderColor = property === 'Border' && transparentBorder && visibilityChanged && shade === 'current'
      const family = followsBorderColor
        ? currentColorFamily(borderValues.visible ? border?.enabledColor : undefined, border?.primitives, useHostTokens, border?.themeColors)
        : typeof fields.colorFamily === 'string' ? fields.colorFamily : defaults[property]
      if (followsBorderColor && family !== fields.colorFamily) setValue('Border.colorFamily', family)
      nextFamilies[property] = family
      const familyChanged = !followsBorderColor && family !== (previousFamilies.current[property] ?? defaults[property])
      previousFamilies.current[property] = family
      const preferred = familyChanged && border?.primitives
        ? Object.hasOwn(border.primitives, `${family}-500`) ? `${family}-500`
          : Object.keys(border.primitives).find((option) => familyOf(option) === family)
        : undefined
      const selected = preferred ?? (typeof shade === 'string' && familyOf(shade) === family ? shade : 'current')
      if (preferred && preferred !== shade) setValue(`${colorGroup(property)}.shade`, preferred)
      const proposal = border && (property !== 'Border' || borderValues.visible === true)
        && primitiveBorderTrial(border, selected)
      flat[`try${sourceProperty}Color`] = selected
      flat[`${sourceProperty.toLowerCase()}Proposal`] = proposal
        ? { name: borderProposalName(name, sourceProperty), ...proposal }
        : null
    }
    setFamilies((current) => JSON.stringify(current) === JSON.stringify(nextFamilies) ? current : nextFamilies)
    const serialized = JSON.stringify(flat)
    if (serialized === previous.current) return
    const initial = previous.current === ''
    previous.current = serialized
    if (!initial || !controlled) onChange(flat)
  }, [border, borderVisible, controlled, controls, defaults, groups, iconInheritsText, name, onChange, setValue, transparentBorder, useHostTokens, values, visualControls, widthStops])
  if (!groups.length) return null
  // DialKit select options accept text only. Keep its native option and keyboard behavior.
  return <style>{groups.map(({ property, shades }) => {
    const options = `body:has([data-canon-shade-group="${property}"][aria-expanded="true"]) .dialkit-select-dropdown[aria-label="Shade" i] > .dialkit-select-option`
    const rules = shades.map(([, color], index) => {
    // The first option is the current source token, not part of the primitive palette.
    if (!/^(?:#[\da-f]{3,8}|oklch\([\d.% /+-]+\))$/i.test(color)) return ''
    return `${options}:nth-child(${index + 2}) { --canon-shade-swatch: ${color}; }`
    }).join('\n')
    return `
    ${options}:nth-child(n+2)::before {
      content: "";
      display: inline-block;
      width: 0.75rem;
      height: 0.75rem;
      margin-inline-end: 0.5rem;
      vertical-align: middle;
      border: 1px solid var(--dial-border-hover);
      border-radius: var(--dial-radius);
      background-color: var(--canon-shade-swatch);
    }
    ${rules}
  `
  }).join('\n')}</style>
}
