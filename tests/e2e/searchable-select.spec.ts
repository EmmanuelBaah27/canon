import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'playwright/test'

for (const system of ['utilities', 'css-module'] as const) {
  test(`Searchable Select supports keyboard selection in Canon with ${system}`, async ({ page }) => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'canon-select-')))
    const git = (...args: string[]) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root })
    try {
      await mkdir(join(root, 'src/components'), { recursive: true })
      const moduleStyles = system === 'css-module'
      await writeFile(join(root, 'src/components/Field.tsx'), `import type { ComponentProps } from 'react'
export function Field(props: ComponentProps<'input'>) { return <input {...props} /> }`)
      await writeFile(join(root, 'src/components/SearchableSelect.tsx'), `import { useState } from 'react'
import { Field } from './Field'
${moduleStyles ? "import styles from './field.module.css'" : ''}
export function SearchableSelect() {
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const options = ['Apple', 'Apricot', 'Banana'].filter(option => option.toLowerCase().includes(value.toLowerCase()))
  return <div data-state={open ? 'open' : 'closed'}>
    <Field role="combobox" aria-label="Fruit" aria-expanded={open} aria-controls="fruit-options"
      aria-activedescendant={open && options[active] ? 'fruit-' + active : undefined}
      data-slot="field" className=${moduleStyles ? '{styles.field}' : '"px-field"'}
      value={value} onChange={event => { setValue(event.target.value); setActive(0); setOpen(true) }}
      onKeyDown={event => {
        if (event.key === 'Escape') setOpen(false)
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setOpen(true)
          setActive(open ? Math.min(active + 1, Math.max(0, options.length - 1)) : 0)
        }
        if (event.key === 'Enter' && open && options[active]) {
          event.preventDefault()
          setValue(options[active])
          setOpen(false)
        }
      }} />
    {open && <ul id="fruit-options" role="listbox" data-slot="options">
      {options.map((option, index) => <li key={option} id={'fruit-' + index} role="option" aria-selected={index === active}>{option}</li>)}
    </ul>}
  </div>
}`)
      if (moduleStyles) await writeFile(join(root, 'src/components/field.module.css'), '.field { padding-inline: var(--atlas-field-space); }')
      await writeFile(join(root, 'theme.css'), moduleStyles
        ? ':root { --atlas-field-space: 12px; }'
        : '@import "tailwindcss";\n@theme { --spacing-field: 8px; }')
      await writeFile(join(root, 'DESIGN_SYSTEM.md'), 'Use Field for text input.')
      await writeFile(join(root, 'package.json'), '{"type":"module"}')
      await writeFile(join(root, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n")
      await writeFile(join(root, 'canon.design-system.json'), JSON.stringify({
        $schema: 'https://canon.dev/schemas/design-system.v1.json',
        version: 1, tokens: ['theme.css'], components: ['src/components'], rules: ['DESIGN_SYSTEM.md'], themes: ['light'],
        validation: { hardcodedVisualValues: 'approval', sharedComponentBypass: 'approval', unknownBehavioralValues: 'notice' },
      }))
      git('init')
      git('add', '.')
      git('-c', 'user.email=canon@example.test', '-c', 'user.name=Canon', 'commit', '-m', 'Add Select fixture')
      await symlink(join(process.cwd(), 'node_modules'), join(root, 'node_modules'))
      if (moduleStyles) await writeFile(join(root, 'src/components/field.module.css'), '.field { padding-inline: 100px; }')
      await page.goto('/')
      await page.getByRole('button', { name: 'Connect design system' }).click()
      await page.getByRole('textbox').fill(root)
      await page.getByRole('button', { name: 'Review repository' }).click()
      await page.getByRole('button', { name: 'Approve design system' }).dispatchEvent('click')
      await page.getByRole('button', { name: 'New component draft' }).click()
      await page.getByRole('textbox', { name: 'Search components' }).fill('SearchableSelect')
      await page.getByRole('option', { name: /Searchable\s*Select/i }).click()
      const preview = page.frameLocator('iframe[title="Imported component preview"]')
      const field = preview.getByRole('combobox', { name: 'Fruit' })
      await expect(field).toHaveAttribute('aria-expanded', 'false')
      await expect(field).toHaveCSS('padding-left', moduleStyles ? '12px' : '8px')
      await field.fill('ap')
      await expect(preview.getByRole('option')).toHaveText(['Apple', 'Apricot'])
      await field.press('ArrowDown')
      await expect(preview.getByRole('option', { selected: true })).toHaveText('Apricot')
      await field.press('Enter')
      await expect(field).toHaveValue('Apricot')
      await expect(preview.getByRole('listbox')).toHaveCount(0)
      await field.press('ArrowDown')
      await expect(preview.getByRole('listbox')).toBeVisible()
      await field.press('Escape')
      await expect(field).toHaveAttribute('aria-expanded', 'false')
      await expect(preview.getByRole('listbox')).toHaveCount(0)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
}
