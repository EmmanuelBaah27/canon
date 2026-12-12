import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'playwright/test'

test('prompts at three uses and lists the component after approval and merge', async ({ page }) => {
  const root = await mkdtemp(join(tmpdir(), 'canon-promotion-'))
  let passed = false
  const git = (...args: string[]) => execFileSync('git', ['-C', root, '-c', 'core.hooksPath=/dev/null', ...args])
  const saveUses = async (count: number) => {
    await writeFile(join(root, 'Screen.tsx'), `function StatusCard() { return <article>Status</article> }\nexport function Screen() { return <>${'<StatusCard /><SummaryCard />'.repeat(count)}</> }\nfunction SummaryCard() { return <aside>Summary</aside> }\n`)
    git('add', '.')
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', `Add ${count} uses`)
  }
  const connect = async (button: string) => {
    await page.getByRole('button', { name: button, exact: true }).click()
    await page.getByRole('dialog').getByRole('textbox').fill(root)
    await page.getByRole('button', { name: 'Review repository' }).click()
    const scan = page.waitForResponse((response) => response.url().endsWith('/repository/promotion-candidates'))
    await page.getByRole('button', { name: 'Approve design system' }).click()
    expect((await scan).ok()).toBe(true)
  }
  try {
    git('init', '--initial-branch=main')
    git('config', 'user.name', 'Fixture')
    git('config', 'user.email', 'fixture@example.invalid')
    await mkdir(join(root, 'src', 'ui'), { recursive: true })
    await writeFile(join(root, '.gitignore'), 'node_modules/\n')
    await copyFile('package.json', join(root, 'package.json'))
    await copyFile('pnpm-lock.yaml', join(root, 'pnpm-lock.yaml'))
    await symlink(join(process.cwd(), 'node_modules'), join(root, 'node_modules'), 'dir')
    await writeFile(join(root, 'src', 'theme.css'), 'button { background: #164e63; color: white; padding: 8px 16px; border-radius: 8px; }\n')
    await writeFile(join(root, 'src', 'ui', 'Button.tsx'), 'export function Button({ children = "Button" }) { return <button type="button">{children}</button> }\n')
    await writeFile(join(root, 'canon.design-system.json'), JSON.stringify({
      $schema: 'https://canon.dev/schemas/design-system.v1.json', version: 1, tokens: ['src/theme.css'], rules: [], components: ['src/ui'], themes: ['light'],
      validation: { hardcodedVisualValues: 'approval', sharedComponentBypass: 'approval', unknownBehavioralValues: 'notice' },
    }))
    await saveUses(2)
    await page.goto('/')
    await connect('Connect design system')
    await expect(page.frameLocator('iframe[title="Imported component preview"]').getByRole('button', { name: 'Button' })).toBeVisible()
    const prompt = page.getByText(/^Promotion candidates \(/)
    await expect(prompt).toHaveCount(0)
    await saveUses(3)
    await connect('Change')
    await expect(prompt).toHaveCount(1)
    await expect(prompt).toHaveText('Promotion candidates (2)')
    await prompt.click()
    await page.getByRole('button', { name: 'Status Card (3 uses)' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add Status Card to the design system?' })
    await expect(dialog.getByText('src/ui/StatusCard.tsx')).toBeVisible()
    await expect(dialog.locator('pre')).toBeHidden()
    await dialog.getByText('View proposed file').click()
    await expect(dialog.locator('pre')).toContainText('export function StatusCard()')
    expect(git('branch', '--list', 'codex/promote-*').toString()).toBe('')
    await expect(dialog.getByText(/^Screen\.tsx:2:/).first()).toBeHidden()
    await dialog.getByText('View source locations').click()
    await expect(dialog.getByText(/^Screen\.tsx:2:/)).toHaveCount(3)
    await dialog.locator('footer').getByRole('button', { name: 'Discard' }).click()
    await expect(prompt).toHaveText('Promotion candidates (1)')
    expect(git('branch', '--list', 'codex/promote-*').toString()).toBe('')
    await page.getByRole('button', { name: 'Summary Card (3 uses)' }).click()
    const review = page.getByRole('dialog', { name: 'Add Summary Card to the design system?' })
    await expect(review).toBeVisible()
    const head = git('rev-parse', 'HEAD').toString()
    if (process.env.CANON_KEEP_PROMOTION_FIXTURE !== '1') {
      await review.locator('footer').getByRole('button', { name: 'Approve addition' }).click()
      await expect(review.getByRole('status')).toContainText('Created branch')
      const branch = git('branch', '--list', 'codex/promote-summarycard-*').toString().trim()
      expect(git('show', `${branch}:src/ui/SummaryCard.tsx`).toString()).toContain('export function SummaryCard')
      expect(git('rev-parse', 'HEAD').toString()).toBe(head)
      expect(git('status', '--porcelain').toString()).toBe('')
      const sourceEntry = page.getByRole('button', { name: 'Open: Summary Card', exact: true })
      await expect(sourceEntry).toHaveCount(0)
      const merge = review.getByRole('button', { name: 'Merge into main' })
      const untracked = join(root, 'local-notes.txt')
      await writeFile(untracked, 'Keep this change\n')
      await merge.click()
      await expect(review.getByRole('alert')).toContainText('Save or commit your checkout changes')
      expect(git('rev-parse', 'HEAD').toString()).toBe(head)
      await rm(untracked)
      await merge.click()
      await expect(sourceEntry).toBeVisible()
      const promotedCard = page.getByRole('article').filter({ has: sourceEntry })
      await expect(promotedCard.frameLocator('iframe[title="Imported component preview"]').getByText('Summary', { exact: true })).toBeVisible()
      const saved = await page.evaluate(() => sessionStorage.getItem('canon.connected-repository') ?? '')
      expect(saved).toContain('src/ui/SummaryCard.tsx')
      expect(git('rev-parse', 'HEAD').toString()).toBe(git('rev-parse', branch).toString())
      await expect(prompt).toHaveText('Promotion candidates (1)')
      await sourceEntry.click()
      await expect(page).toHaveURL(/#\/s\//)
      await expect(page.getByRole('heading', { name: 'Summary Card', exact: true, level: 1 })).toBeVisible()
    } else {
      await page.reload()
      await expect(prompt).toHaveCount(1)
    }
    passed = true
  } finally {
    if (passed && process.env.CANON_KEEP_PROMOTION_FIXTURE === '1') console.log(`Promotion preview repository: ${root}`)
    else await rm(root, { recursive: true, force: true })
  }
})
