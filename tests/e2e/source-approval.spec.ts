import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'playwright/test'

test('requires approval before applying a connected component edit to shared source', async ({ request, baseURL }) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'canon-connected-approval-')))
  const path = 'src/components/notice.tsx'
  const before = 'export function Notice() { return <div className="border border-line bg-panel" /> }\n'
  const git = (...args: string[]) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, stdio: 'pipe' })
  const post = (action: string, data: object) => request.post('/__lab/' + action, { data, headers: { Origin: baseURL! } })
  try {
    await mkdir(join(root, 'src/components'), { recursive: true })
    await writeFile(join(root, path), before)
    await writeFile(join(root, 'theme.css'), '@theme inline {\n  --color-panel: white;\n  --color-line: gray;\n  --color-gray-500: gray;\n}\n')
    await writeFile(join(root, 'DESIGN_SYSTEM.md'), 'Use declared tokens.\n')
    await writeFile(join(root, 'canon.design-system.json'), JSON.stringify({
      $schema: 'https://canon.dev/schemas/design-system.v1.json',
      version: 1, tokens: ['theme.css'], components: ['src/components'], rules: ['DESIGN_SYSTEM.md'], themes: ['light'],
      validation: { hardcodedVisualValues: 'approval', sharedComponentBypass: 'approval', unknownBehavioralValues: 'notice' },
    }))
    git('init')
    git('add', '.')
    git('-c', 'user.email=canon@example.test', '-c', 'user.name=Canon', 'commit', '-m', 'Add Notice')
    const { connection } = await (await post('repository/connect', { kind: 'local', path: root })).json()
    const discovery = await post('repository/discover', { connection })
    await expect(discovery).toBeOK()
    const { proposal } = await discovery.json()
    await expect(await post('repository/approve', { connection, proposal, manifest: proposal.manifest })).toBeOK()
    const { components } = await (await post('repository/components', { connection })).json()
    const componentId = components.find(({ name }: { name: string }) => name === 'Notice').id
    const { manifest } = await (await post('draft/create', { connection, componentId })).json()
    const identity = { draftId: componentId + '-test', draftRevision: 2 }
    const response = await post('draft/review-source', {
      ...identity, connection, componentId, commit: manifest.source.commit,
      targets: [
        { part: 'Notice', choices: {}, values: { borderWidth: '2' } },
        { part: 'Notice', choices: {}, values: { tryBackgroundColor: 'gray-500', backgroundProposal: { primitive: 'gray-500' } } },
      ],
    })
    await expect(response).toBeOK()
    const review = await response.json()
    expect(review.files).toHaveLength(2)
    expect(review.files[0].diff).toContain('border-2 border-line bg-notice-background')
    expect(await readFile(join(root, path), 'utf8')).toBe(before)
    const approval = { ...identity, proposalId: review.id }
    expect((await post('draft/apply-source', approval)).status()).toBe(400)
    expect(await readFile(join(root, path), 'utf8')).toBe(before)
    await expect(await post('draft/apply-source', { ...approval, confirmation: 'Approve and apply' })).toBeOK()
    expect(await readFile(join(root, path), 'utf8')).toContain('border-2 border-line bg-notice-background')
    expect(await readFile(join(root, 'theme.css'), 'utf8')).toContain('--color-notice-background: var(--color-gray-500);')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('selects a radius token and keeps padding as an exact-value fallback', async ({ page }) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'canon-non-color-token-')))
  const path = 'src/components/button.tsx'
  const before = 'export function Button() { return <button data-slot="button" className="rounded-md p-1">Button</button> }\n'
  const git = (...args: string[]) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, stdio: 'pipe' })
  try {
    await mkdir(join(root, 'src/components'), { recursive: true })
    await writeFile(join(root, path), before)
    await writeFile(join(root, 'theme.css'), '@import "tailwindcss";\n@theme {\n  --radius-sm: 4px;\n  --radius-md: 8px;\n  --radius-lg: 12px;\n}\n')
    await writeFile(join(root, 'DESIGN_SYSTEM.md'), 'Use declared tokens.\n')
    await writeFile(join(root, 'package.json'), '{"type":"module"}\n')
    await writeFile(join(root, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n")
    await writeFile(join(root, 'canon.design-system.json'), JSON.stringify({
      $schema: 'https://canon.dev/schemas/design-system.v1.json',
      version: 1, tokens: ['theme.css'], components: ['src/components'], rules: ['DESIGN_SYSTEM.md'], themes: ['light'],
      validation: { hardcodedVisualValues: 'approval', sharedComponentBypass: 'approval', unknownBehavioralValues: 'notice' },
    }))
    git('init')
    git('add', '.')
    git('-c', 'user.email=canon@example.test', '-c', 'user.name=Canon', 'commit', '-m', 'Add Button')
    await symlink(join(process.cwd(), 'node_modules'), join(root, 'node_modules'))
    await page.goto('/')
    await page.getByRole('button', { name: 'Connect design system' }).click()
    await page.getByRole('textbox').fill(root)
    await page.getByRole('button', { name: 'Review repository' }).click()
    await page.getByRole('button', { name: 'Approve design system' }).dispatchEvent('click')
    await page.getByRole('button', { name: 'New component draft' }).click()
    await page.getByRole('textbox', { name: 'Search components' }).fill('Button')
    await page.getByRole('option', { name: /^Button / }).click()

    const button = page.locator('iframe[title="Imported component preview"]').contentFrame().locator('[data-slot="button"]')
    await page.getByRole('button', { name: /^Radius/i }).click()
    await page.getByRole('option', { name: /^rounded[ -]sm$/i }).click()
    await page.getByRole('button', { name: /^Padding/i }).click()
    await page.getByRole('option', { name: /^p[ -]2$/i }).click()
    await expect(button).toHaveClass(/\brounded-sm\b/)
    await expect(button).toHaveCSS('padding-left', '8px')

    await page.getByRole('button', { name: 'Review edits' }).click()
    const review = page.getByRole('dialog', { name: 'Review shared source edits' })
    await expect(review.getByRole('heading', { name: 'Existing design-system tokens' })).toBeVisible()
    await expect(review.getByText('Button · Padding · Exact value', { exact: true })).toBeVisible()
    await expect(review.getByText('Exact value: p-2', { exact: true })).toBeVisible()
    await review.getByRole('button', { name: 'Button Radius design-system token' }).click()
    await page.getByRole('menuitemradio', { name: /^radius-sm /i }).click()
    await expect(review.getByRole('region', { name: 'Edited component' }).locator('iframe').contentFrame().locator('[data-slot="button"]'))
      .toHaveClass(/\brounded-sm\b/)
    await review.getByText(path, { exact: true }).click()
    await expect(review.locator('pre:visible')).toContainText(/rounded-sm/)
    await expect(review.locator('pre:visible')).toContainText(/p-2/)
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await review.getByRole('button', { name: 'Copy diff' }).click()
    const combined = await page.evaluate(() => navigator.clipboard.readText())
    expect(combined).toContain(`+++ b/${path}`)
    expect(combined).toContain('rounded-sm p-2')
    await review.getByRole('button', { name: 'Approve and apply' }).click()
    await expect(review).toHaveCount(0)
    const applied = await readFile(join(root, path), 'utf8')
    expect(applied).toContain('rounded-sm')
    expect(applied).toContain('p-2')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
