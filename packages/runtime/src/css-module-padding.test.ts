import { expect, it } from 'vitest'
import { cssModuleFields, cssModulePadding } from './css-module-padding'

it('identifies the stylesheet and exact value for a direct field binding', () => {
  const source = "import styles from './field.module.css'; export const Select = () => <Field data-slot='field' className={styles.field} />"
  expect(cssModuleFields(source, 'src/Select.tsx')).toEqual([{ slot: 'field', path: 'src/field.module.css', className: 'field' }])
  const css = '.field { padding-inline: var(--field-space); }'
  const binding = cssModulePadding(css, 'field')
  expect(binding).toBeDefined()
  expect(css.slice(binding!.offset, binding!.offset + binding!.original.length)).toBe('var(--field-space)')
})

it('refuses repeated field bindings and ambiguous padding rules', () => {
  const field = "<Field data-slot='field' className={styles.field} />"
  const source = "import styles from './field.module.css'; export const Select = () => <>" + field + field + '</>'
  expect(cssModuleFields(source, 'src/Select.tsx')).toEqual([])
  expect(cssModulePadding('.other .field { padding-inline: var(--space); }', 'field')).toBeUndefined()
  expect(cssModulePadding('.field { padding: 0; padding-inline: var(--space); }', 'field')).toBeUndefined()
})
