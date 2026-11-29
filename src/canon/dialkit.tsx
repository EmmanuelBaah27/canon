import { useEffect, useMemo, useRef, useState } from 'react'
import { useDialKit, type DialConfig } from 'dialkit'
import type { DerivedControl } from '../../packages/runtime/src/control-derivation'
import { dialConfig } from './dialkit-model'
import { borderControls, borderProposalName, primitiveBorderTrial, type BorderEvidence } from './visual-editors'

const colorGroups = ['Border', 'Background', 'Text', 'Icon'] as const
const familyOf = (color: string) => color.split('-')[0]
const shadeKey = (property: string) => property === 'Border' ? 'shade' : `${property.toLowerCase()}Shade`
const objectGroup = (value: unknown) => value && typeof value === 'object' ? value : {}

export function SourceDialkit({ draftId, name, title = name, controls, border, onChange }: { draftId: string; name: string; title?: string; controls: DerivedControl[]; border?: BorderEvidence; onChange: (values: Record<string, unknown>) => void }) {
  const [families, setFamilies] = useState<Record<string, string>>({})
  const groups = useMemo(() => colorGroups.flatMap((property) => {
    const current = property === 'Border' ? border?.original?.slice(7) : border?.colors?.[property]
    if (!current || !border?.primitives) return []
    const shades = Object.entries(border.primitives).filter(([color]) => familyOf(color) === (families[property] ?? 'gray'))
    return [{ property, current, shades }]
  }), [border, families])
  const config = useMemo<DialConfig>(() => {
    if (!border) return dialConfig(controls)
    const base = border.original ? dialConfig(borderControls(border)).Properties : {}
    const familyOptions = [...new Set(Object.keys(border.primitives ?? {}).map(familyOf))].sort()
    return {
      ...(border.original && !border.primitives ? { Border: base } : {}),
      ...Object.fromEntries(groups.map(({ property, current, shades }) => [property, {
        ...(property === 'Border' ? objectGroup(base) : {}),
        colorFamily: { type: 'select', default: 'gray', options: familyOptions },
        [shadeKey(property)]: { type: 'select', default: 'current',
          options: [{ value: 'current', label: `Current (${current})` }, ...shades.map(([color]) => color)] },
        proposeToken: { type: 'action', label: 'Propose semantic token' },
      }])),
    }
  }, [border, controls, groups])
  const panelId = `source-${draftId}${border?.primitives ? '-border-trials-v2' : border ? '-source-editors-v1' : ''}`
  const trials = useRef<Record<string, unknown>>({})
  const values = useDialKit(title, config, {
    id: panelId, defaultCollapsed: false, persist: { storage: 'sessionStorage' },
    onAction: (action) => {
      const [property, command] = action.split('.')
      if (!border || command !== 'proposeToken' || !groups.some((group) => group.property === property)) return
      const selected = primitiveBorderTrial(border, trials.current[property])
      const key = property.toLowerCase()
      onChange(selected ? {
        [`${key}Proposal`]: { name: borderProposalName(name, property), ...selected },
        colorProposalMessage: '',
      } : { colorProposalMessage: 'Choose a primitive color before proposing a token.' })
    },
  })
  const previous = useRef('')
  useEffect(() => {
    const flat: Record<string, unknown> = border ? { ...objectGroup(values.Border) } : { ...objectGroup(values.Properties), ...objectGroup(values.Advanced) }
    const nextFamilies: Record<string, string> = {}
    for (const { property } of groups) {
      const fields = objectGroup(values[property]) as Record<string, unknown>
      const family = typeof fields.colorFamily === 'string' ? fields.colorFamily : 'gray'
      nextFamilies[property] = family
      const shade = fields[shadeKey(property)]
      const selected = typeof shade === 'string' && familyOf(shade) === family ? shade : 'current'
      trials.current[property] = selected
      flat[`try${property}Color`] = selected
    }
    setFamilies((current) => JSON.stringify(current) === JSON.stringify(nextFamilies) ? current : nextFamilies)
    const serialized = JSON.stringify(flat)
    if (serialized !== previous.current) { previous.current = serialized; onChange(flat) }
  }, [border, groups, onChange, values])
  if (!groups.length) return null
  // DialKit select options accept text only. Keep its native option and keyboard behavior.
  return <style>{groups.map(({ property, shades }) => {
    const label = property === 'Border' ? 'Shade' : `${property} Shade`
    const options = `.dialkit-select-dropdown[aria-label="${label}" i] > .dialkit-select-option`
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
