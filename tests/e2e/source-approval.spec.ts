import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'playwright/test'
import { dialSection } from './dialkit-section'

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

test('reviews several imported edits and applies the combined patch to a disposable checkout', async ({ page, request, baseURL }) => {
  const temporary = await realpath(await mkdtemp(join(tmpdir(), 'canon-review-workflow-')))
  const root = join(temporary, 'source')
  const path = 'src/components/ui/badge.tsx'
  const usagePath = 'src/components/ui/badge-usage.tsx'
  const git = (...args: string[]) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, stdio: 'pipe' })
  const post = (action: string, data: object) => request.post('/__lab/' + action, { data, headers: { Origin: baseURL! } })
  try {
    execFileSync('git', ['clone', '--quiet', '--no-hardlinks', process.cwd(), root], { stdio: 'pipe' })
    await symlink(join(process.cwd(), 'node_modules'), join(root, 'node_modules'))
    await writeFile(join(root, usagePath), "import { Badge } from './badge'\nexport function BadgeUsage() { return <Badge>Existing usage</Badge> }\n")
    git('add', usagePath)
    git('-c', 'user.email=canon@example.test', '-c', 'user.name=Canon', 'commit', '-m', 'Add Badge usage fixture')
    const before = await readFile(join(root, path), 'utf8')

    await page.goto('/')
    await page.getByRole('button', { name: 'Connect design system' }).click()
    await page.getByRole('textbox').fill(root)
    await page.getByRole('button', { name: 'Review repository' }).click()
    await page.getByRole('button', { name: 'Approve design system' }).dispatchEvent('click')
    await page.getByRole('button', { name: 'New component draft' }).click()
    await page.getByRole('textbox', { name: 'Search components' }).fill('Badge')
    await page.getByRole('option', { name: /^Badge / }).click()

    const canvas = page.getByRole('region', { name: 'Preview canvas' })
    const badge = canvas.locator('iframe[title="Imported component preview"]').contentFrame().locator('[data-slot="badge"]')
    const border = dialSection(page, 'Border')
    await expect(badge).toHaveCSS('border-top-width', '0px')
    await border.getByText('On', { exact: true }).click()
    await border.getByRole('button', { name: /^Width 1$/i }).click()
    await page.getByRole('option', { name: '2', exact: true }).click()
    const backgroundShade = dialSection(page, 'Background').getByRole('button', { name: /^Shade/i })
    await backgroundShade.click()
    await page.getByRole('option', { name: 'Black', exact: true }).click()
    await expect(badge).toHaveCSS('border-top-width', '2px')

    await page.getByRole('button', { name: 'Review edits' }).click()
    const review = page.getByRole('dialog', { name: 'Review shared source edits' })
    await expect(review.getByRole('region', { name: 'Original component' }).locator('iframe').contentFrame().locator('[data-slot="badge"]'))
      .toHaveCSS('border-top-width', '0px')
    await expect(review.getByRole('region', { name: 'Edited component' }).locator('iframe').contentFrame().locator('[data-slot="badge"]'))
      .toHaveCSS('border-top-width', '2px')
    await review.getByRole('button', { name: 'Badge Background semantic color' }).click()
    await page.getByRole('menuitemradio', { name: /^accent Light/i }).click()
    await review.getByText(path, { exact: true }).click()
    await expect(review.locator('pre:visible')).toContainText(/border-2/)
    await expect(review.locator('pre:visible')).toContainText(/bg-accent/)
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await review.getByRole('button', { name: 'Copy diff' }).click()
    const combined = await page.evaluate(() => navigator.clipboard.readText())
    expect(combined).toContain(`+++ b/${path}`)
    expect(combined).toContain('border-2')
    expect(combined).toContain('bg-accent')
    await writeFile(join(root, path), before + '\n// stale source\n')
    await review.getByRole('button', { name: 'Approve and apply' }).click()
    await expect(review.getByRole('alert')).toContainText('Source changed')
    expect(await readFile(join(root, path), 'utf8')).toBe(before + '\n// stale source\n')
    await writeFile(join(root, path), before)
    await review.getByRole('button', { name: 'Close' }).click()
    await border.getByRole('button', { name: /^Width 2$/i }).click()
    await page.getByRole('option', { name: '4', exact: true }).click()
    await border.getByRole('button', { name: /^Width 4$/i }).click()
    await page.getByRole('option', { name: '2', exact: true }).click()
    await page.getByRole('button', { name: 'Review edits' }).click()
    await review.getByRole('button', { name: 'Badge Background semantic color' }).click()
    await page.getByRole('menuitemradio', { name: /^accent Light/i }).click()
    await review.getByRole('button', { name: 'Approve and apply' }).click()
    await expect(review).toHaveCount(0)
    const applied = await readFile(join(root, path), 'utf8')
    expect(applied).not.toBe(before)
    expect(applied).toContain('border-2')
    expect(applied).toContain('bg-accent')

    git('add', path)
    git('-c', 'user.email=canon@example.test', '-c', 'user.name=Canon', 'commit', '-m', 'Apply reviewed Badge edit')
    const { connection } = await (await post('repository/connect', { kind: 'local', path: root })).json()
    const discovery = await post('repository/discover', { connection })
    await expect(discovery).toBeOK()
    const { proposal } = await discovery.json()
    await expect(await post('repository/approve', { connection, proposal, manifest: proposal.manifest })).toBeOK()
    const { components } = await (await post('repository/components', { connection })).json()
    await page.evaluate(({ connection, components }) => {
      sessionStorage.setItem('canon.connected-repository', JSON.stringify({ connection, components }))
      sessionStorage.removeItem('canon.source-drafts.v1')
    }, { connection, components })
    await page.reload()

    for (const [name, text] of [['Badge', 'In review'], ['BadgeUsage', 'Existing usage']] as const) {
      await page.getByRole('button', { name: 'New component draft' }).click()
      await page.getByRole('textbox', { name: 'Search components' }).fill(name)
      await page.getByRole('option', { name: new RegExp(`^${name} `) }).click()
      const rendered = page.locator('iframe[title="Imported component preview"]').contentFrame().getByText(text, { exact: true })
      await expect(rendered).toHaveCSS('border-top-width', '2px')
      await expect(rendered).toHaveClass(/\bbg-accent\b/)
      await page.getByRole('link', { name: 'Lab' }).click()
    }
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
})
