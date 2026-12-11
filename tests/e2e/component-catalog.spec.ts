import { resolve } from 'node:path'
import { expect, test } from 'playwright/test'

test('searches approved components, renders a card preview, and opens its draft', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'All work', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Connect design system' }).click()
  await page.getByRole('textbox').fill(resolve('.'))
  await page.getByRole('button', { name: 'Review repository' }).click()
  await page.getByRole('button', { name: 'Approve design system' }).dispatchEvent('click')
  await expect(page.getByRole('button', { name: 'All work', exact: true })).toHaveCount(0)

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
  await page.getByRole('button', { name: 'Undo stroke' }).click()
  await page.goBack()
  await page.getByRole('tab', { name: 'Drafts', exact: true }).click()
  const kbdDraft = page.getByRole('link', { name: 'Open Kbd', exact: true }).locator('..')
  await expect(kbdDraft.getByText('Unapplied', { exact: true })).toHaveCount(0)

  // Seed the same stored draft value that DialKit saves.
  await page.evaluate(() => {
    const key = 'canon.source-drafts.v1'
    const drafts = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    drafts[0].values.borderWidth = '2'
    sessionStorage.setItem(key, JSON.stringify(drafts))
  })
  await page.reload()
  await page.getByRole('tab', { name: 'Drafts', exact: true }).click()
  await expect(kbdDraft.getByText('Unapplied', { exact: true })).toBeVisible()
})
