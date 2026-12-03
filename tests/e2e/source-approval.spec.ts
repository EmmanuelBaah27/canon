import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'playwright/test'

test('checks and undoes a control repair before applying a separately approved source edit', async ({ page, request, baseURL }) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'canon-connected-approval-')))
  const path = 'src/components/notice.tsx'
  const before = 'export function Notice() { return <div className="border border-line bg-panel"><span data-slot="label" className="rounded-custom" /></div> }\n'
  const git = (...args: string[]) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, stdio: 'pipe' })
  const post = (action: string, data: object) => request.post('/__lab/' + action, { data, headers: { Origin: baseURL! } })
  try {
    await mkdir(join(root, 'src/components'), { recursive: true })
    await writeFile(join(root, path), before)
    await writeFile(join(root, 'theme.css'), '@theme inline {\n  --color-panel: white;\n  --color-line: gray;\n  --color-gray-500: gray;\n  --radius-sm: 4px;\n}\n')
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
    git('-c', 'user.email=canon@example.test', '-c', 'user.name=Canon', 'commit', '-m', 'Add Notice')
    await symlink(join(process.cwd(), 'node_modules'), join(root, 'node_modules'))
    const { connection } = await (await post('repository/connect', { kind: 'local', path: root })).json()
    const discovery = await post('repository/discover', { connection })
    await expect(discovery).toBeOK()
    const { proposal } = await discovery.json()
    await expect(await post('repository/approve', { connection, proposal, manifest: proposal.manifest })).toBeOK()
    const { components } = await (await post('repository/components', { connection })).json()
    const componentId = components.find(({ name }: { name: string }) => name === 'Notice').id
    const { manifest } = await (await post('draft/create', { connection, componentId })).json()
    const identity = { draftId: componentId + '-test', draftRevision: 2 }
    const candidate = {
      ...identity, connection, componentId, commit: manifest.source.commit,
      slot: 'label', property: 'Radius', before: 'rounded-custom', after: 'rounded-sm',
    }
    const failedRepair = await post('draft/check-control-repair', { ...candidate, after: 'rounded-unknown' })
    expect(failedRepair.status()).toBe(422)
    expect((await failedRepair.json()).error).toContain('did not restore the requested control')
    const checkedRepair = await post('draft/check-control-repair', candidate)
    await expect(checkedRepair).toBeOK()
    const verified = await checkedRepair.json()
    expect(verified.control).toMatchObject({ label: 'Radius', original: 'rounded-sm' })
    expect(verified.diff).toContain('+++ b/src/components/notice.tsx')
    expect(verified.diff).toContain('+export function Notice() { return <div className="border border-line bg-panel"><span data-slot="label" className="rounded-sm" />')
    expect(verified.id).toBeUndefined()
    expect(await readFile(join(root, path), 'utf8')).toBe(before)
    const stagedResponse = await post('draft/check-control-repair', { ...candidate, stage: true })
    await expect(stagedResponse).toBeOK()
    const { revision } = await stagedResponse.json()
    expect(revision).toMatch(/^repair:/)
    const preview = async (revision?: string) => {
      const response = await post('draft/preview-module', {
        repositoryId: manifest.repositoryId, commit: manifest.source.commit, path, exportName: 'Notice',
        componentId, draftId: identity.draftId, revision,
      })
      await expect(response).toBeOK()
      return response.json()
    }
    const repairedPreview = await preview(revision)
    expect(repairedPreview.frame.html).toContain('rounded-sm')
    expect(repairedPreview.slotEditors).toEqual(expect.arrayContaining([
      expect.objectContaining({ slot: 'label', controls: expect.arrayContaining([expect.objectContaining({ label: 'Radius' })]) }),
    ]))
    const originalPreview = await preview()
    expect(originalPreview.frame.html).toContain('rounded-custom')
    expect(originalPreview.slotEditors.find(({ slot }: { slot: string }) => slot === 'label')).toBeUndefined()
    const reviewRepair = (draftId: string, sourceRevision?: string) => post('draft/review-source', {
      ...identity, draftId, connection, componentId, commit: manifest.source.commit, sourceRevision, targets: [],
    })
    const stagedReview = await reviewRepair(identity.draftId, revision)
    await expect(stagedReview).toBeOK()
    expect((await stagedReview.json()).files[0].diff).toContain('rounded-sm')
    expect((await reviewRepair(componentId + '-other', revision)).ok()).toBe(false)
    const baseReview = await reviewRepair(identity.draftId)
    await expect(baseReview).toBeOK()
    expect((await baseReview.json()).files).toEqual([])
    expect(await readFile(join(root, path), 'utf8')).toBe(before)
    await page.goto('/')
    await page.getByRole('button', { name: 'Connect design system' }).click()
    await page.getByRole('textbox').fill(root)
    await page.getByRole('button', { name: 'Review repository' }).click()
    await page.getByRole('button', { name: 'Approve design system' }).dispatchEvent('click')
    await page.getByRole('button', { name: 'New component draft' }).click()
    await page.getByRole('textbox', { name: 'Search components' }).fill('Notice')
    await page.getByRole('option', { name: /^Notice / }).click()
    const label = page.frameLocator('iframe[title="Imported component preview"]').locator('[data-slot="label"]')
    await expect(label).toHaveClass('rounded-custom')
    await page.getByRole('button', { name: /^Issues/ }).click()
    const repairIssue = page.getByText('The label layer has no Radius control for rounded-custom.')
    await expect(repairIssue).toBeVisible()
    await page.getByRole('button', { name: 'Repair with chat' }).click()
    const dialog = page.getByRole('dialog', { name: 'Repair with chat' })
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await dialog.getByRole('button', { name: 'Copy chat brief' }).click()
    const brief = await page.evaluate(() => navigator.clipboard.readText())
    expect(brief).toContain('"slot": "label"')
    expect(brief).toContain('"property": "Radius"')
    expect(brief).toContain('"before": "rounded-custom"')
    expect(brief).toContain('"conditions"')
    expect(brief).toContain('"dark": false')
    expect(brief).toContain(manifest.source.commit)
    await page.context().route('https://chatgpt.com/', route =>
      route.fulfill({ contentType: 'text/html', body: '<title>Chat handoff destination</title>' }))
    const [chat] = await Promise.all([
      page.context().waitForEvent('page'),
      dialog.getByRole('link', { name: 'Open ChatGPT' }).click(),
    ])
    await expect(chat).toHaveURL('https://chatgpt.com/')
    await chat.close()
    const replacement = dialog.getByRole('textbox', { name: 'Proposed replacement class' })
    await replacement.fill('rounded-unknown')
    await dialog.getByRole('button', { name: 'Check repair' }).click()
    await expect(dialog.getByRole('status')).toContainText('did not restore the requested control')
    await expect(dialog.getByRole('button', { name: 'Preview repair' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(repairIssue).toBeVisible()
    await page.getByRole('button', { name: 'Repair with chat' }).click()
    await replacement.fill('rounded-sm')
    await dialog.getByRole('button', { name: 'Check repair' }).click()
    await expect(dialog.locator('pre')).toContainText('className="rounded-sm"')
    await dialog.getByRole('button', { name: 'Preview repair' }).click()
    await expect(label).toHaveClass('rounded-sm')
    await expect(repairIssue).toHaveCount(0)
    await page.getByRole('button', { name: 'Layers', exact: true }).click()
    await page.getByRole('group', { name: 'Component layers' }).getByRole('button', { name: 'Label', exact: true }).click()
    await expect(page.getByRole('button', { name: /^Radius/i })).toBeVisible()
    await page.getByRole('button', { name: 'Undo Repair Radius' }).click()
    await expect(label).toHaveClass('rounded-custom')
    await page.getByRole('button', { name: /^Issues/ }).click()
    await expect(repairIssue).toBeVisible()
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
