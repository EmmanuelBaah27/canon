import { expect, it } from 'vitest'
import { dialConfig, isPreviewProperty } from './dialkit-model'

it('groups editable props by purpose', () => {
  const config = dialConfig([
    { id: 'disabled', label: 'Disabled', control: 'switch', section: 'properties', structural: false, defaultValue: false },
    { id: 'radius', label: 'Radius', control: 'slider', section: 'advanced', structural: false, min: 0, max: 24, defaultValue: 12 },
  ])
  expect(config.Behavior).toMatchObject({ disabled: false })
  expect(config.Advanced).toMatchObject({ radius: [12, 0, 24, 1] })
})

it('only forwards values the imported preview can use as live props', () => {
  const setting = { label: 'Setting', control: 'switch', section: 'properties', structural: false } as const
  for (const id of ['asChild', 'as', 'children', 'className', 'style', 'render', 'defaultChecked', 'onValueChange', 'token-binding:0']) {
    expect(isPreviewProperty({ ...setting, id })).toBe(false)
  }
  expect(isPreviewProperty({ ...setting, id: 'readOnly' })).toBe(true)
  expect(isPreviewProperty({ ...setting, id: 'leadingIcon', control: 'icon' })).toBe(false)
  expect(isPreviewProperty({ ...setting, id: 'customSlot', structural: true })).toBe(false)
})
