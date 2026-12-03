import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'playwright/test'

test('requires approval before applying a connected component edit to shared source', async ({ request, baseURL }) => {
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
