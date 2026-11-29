import { resolve } from 'node:path'
import { expect, test } from 'playwright/test'

test('selects real menu layers and tunes each layer independently', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Connect design system' }).click()
  await page.getByRole('textbox').fill(resolve('.'))
  await page.getByRole('button', { name: 'Review repository' }).click()
  await page.getByRole('button', { name: 'Approve design system' }).dispatchEvent('click')
  await page.getByRole('button', { name: 'New component draft' }).click()
  await page.getByRole('textbox', { name: 'Search components' }).fill('DropdownMenu')
  await page.getByRole('option', { name: /^DropdownMenu / }).click()

  await page.getByRole('button', { name: 'Layers', exact: true }).click()
  const layers = page.getByRole('group', { name: 'Component layers' })
  const menu = page.getByRole('menu')
  const item = page.getByRole('menuitem', { name: 'Delete workspace' })
  const iconShade = page.getByRole('button', { name: /^Icon Shade/i })
  const backgroundShade = page.getByRole('button', { name: /^Background Shade/i })
  await expect(layers.getByRole('button', { name: 'Item' })).toHaveAttribute('aria-pressed', 'true')
  await expect(iconShade).toBeVisible()
  await layers.getByRole('button', { name: 'Content' }).click()
  await expect(iconShade).toHaveCount(0)
  await backgroundShade.click()
  await page.getByRole('option', { name: /^gray[ -]500$/i }).click()
  await expect(menu).toHaveCSS('background-color', 'oklch(0.551 0.027 264.364)')

  await page.getByRole('button', { name: 'Propose semantic token' }).click()
  await expect(page.getByText('Proposed token: --color-dropdownmenucontent-background → gray-500')).toBeVisible()

  await page.getByRole('button', { name: /^Issues/ }).click()
  await expect(backgroundShade).toBeVisible()
  await page.getByRole('button', { name: 'Layers', exact: true }).click()
  await expect(layers.getByRole('button', { name: 'Content' })).toHaveAttribute('aria-pressed', 'true')

  await item.click()
  await expect(layers.getByRole('button', { name: 'Item' })).toHaveAttribute('aria-pressed', 'true')
  await iconShade.click()
  await page.getByRole('option', { name: /^gray[ -]400$/i }).click()
  await expect(item.locator('svg')).toHaveCSS('color', 'oklch(0.707 0.022 261.325)')
  await expect(menu).toHaveCSS('background-color', 'oklch(0.551 0.027 264.364)')

  await layers.getByRole('button', { name: 'Trigger' }).click()
  await expect(iconShade).toHaveCount(0)
  await expect(backgroundShade).toHaveCount(0)
  await expect(layers.getByRole('button', { name: 'Trigger' })).toHaveAttribute('aria-pressed', 'true')
})
