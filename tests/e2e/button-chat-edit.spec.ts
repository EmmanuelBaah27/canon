import { expect, test } from 'playwright/test'

test('updates Button editors from the selected workspace revision', async ({ page }) => {
  await page.goto('/#/s/button-chat-edit')
  const button = page.getByRole('button', { name: 'Save workspace', exact: true })
  const background = page.getByRole('button', { name: /^Background Shade/i })
  const text = page.getByRole('button', { name: /^Text Shade/i })
  await expect(button).toHaveClass(/bg-accent/)
  await expect(background).toBeVisible()
  await expect(text).toBeVisible()
  await page.getByRole('button', { name: 'Undo background' }).click()
  await expect(button).not.toHaveClass(/bg-accent/)
  await expect(background).toHaveCount(0)
  await expect(text).toBeVisible()
  await page.getByRole('button', { name: 'Redo background' }).click()
  await expect(background).toBeVisible()
})
