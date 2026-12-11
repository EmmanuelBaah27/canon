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

  await page.getByRole('tab', { name: 'Drafts', exact: true }).click()
  const draft = page.getByRole('link', { name: 'Open Button chat edit' }).locator('..')
  await expect(draft).toBeVisible()
  const menu = draft.getByRole('button', { name: 'Draft menu' })
  await expect(menu.locator('svg')).toHaveAttribute('data-canon-icon', 'IconDotGrid1x3HorizontalTight')
  await menu.click()
  await expect(page.getByRole('menuitem', { name: 'Discard draft' })).toBeVisible()
  await page.keyboard.press('Escape')
  const thumbnailClass = await draft.getAttribute('class')
  await expect(catalog).toBeHidden()
  await page.getByRole('tab', { name: 'Source', exact: true }).click()
  await expect(search).toHaveValue('Kbd')

  const card = catalog.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Open: Kbd', exact: true }) })
  const sourceCard = card.locator('article')
  await expect(sourceCard).toHaveClass(thumbnailClass ?? '')
  const frame = card.locator('iframe[title="Imported component preview"]')
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts', { timeout: 30_000 })
  await expect(frame.contentFrame().locator('kbd[data-slot=kbd]')).toBeVisible()
  await card.getByRole('button', { name: 'Open: Kbd', exact: true }).click()
  await expect(page).toHaveURL(/#\/s\//)
  await expect(page.getByRole('heading', { name: 'Kbd', level: 1 })).toBeVisible()
})
