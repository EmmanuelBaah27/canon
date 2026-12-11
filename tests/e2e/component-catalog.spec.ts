import { resolve } from 'node:path'
import { expect, test } from 'playwright/test'

test('searches approved components, renders a card preview, and opens its draft', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Connect design system' }).click()
  await page.getByRole('textbox').fill(resolve('.'))
  await page.getByRole('button', { name: 'Review repository' }).click()
  await page.getByRole('button', { name: 'Approve design system' }).dispatchEvent('click')

  const catalog = page.getByRole('region', { name: 'Source components' })
  const search = catalog.getByRole('searchbox', { name: 'Search components' })
  await search.fill('does-not-exist')
  await expect(catalog.getByText('No matching components.')).toBeVisible()
  await search.fill('Kbd')

  const card = catalog.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Open: Kbd', exact: true }) })
  const frame = card.locator('iframe[title="Imported component preview"]')
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts', { timeout: 30_000 })
  await expect(frame.contentFrame().locator('kbd[data-slot=kbd]')).toBeVisible()
  await card.getByRole('button', { name: 'Open: Kbd', exact: true }).click()
  await expect(page).toHaveURL(/#\/s\//)
  await expect(page.getByRole('heading', { name: 'Kbd', level: 1 })).toBeVisible()
})
