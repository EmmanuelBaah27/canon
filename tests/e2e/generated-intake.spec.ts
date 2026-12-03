import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'playwright/test'

test('draft creation checks generated source against the contract at the approved commit', async ({ request, baseURL }) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'canon-generated-intake-')))
  const post = (action: string, data: object) => request.post('/__lab/' + action, { data, headers: { Origin: baseURL! } })
  const behavior = ['search', 'arrow-navigation', 'commit', 'dismiss']
  const systems = ['northwind', 'atlas'].map(id => ({
    id, components: [{ module: `@${id}/select`, exportName: 'Select', behaviors: behavior }],
    tokens: [id === 'atlas' ? '--atlas-space' : 'px-northwind-space'],
    tokenNamespaces: [`${id}-space`], stylingTool: id === 'atlas' ? 'css-module' : 'utility-classes',
    requiredLayers: ['slot:field', 'state:open', 'state:closed'], requiredBehaviors: behavior,
  }))
  const output = (name: string, system: string) => `import { Select } from '@${system}/select'
export function ${name}() {
  return <Select><Select.Field data-slot="field" className="px-${system}-space"/><Select.List data-state="open"/><Select.Empty data-state="closed"/></Select>
}
`
  try {
    await mkdir(join(root, 'src/components'), { recursive: true })
    await writeFile(join(root, 'src/components/search.tsx'), output('Search', 'northwind'))
    const atlas = (name: string) => "import styles from './atlas.module.css'\n"
      + output(name, 'atlas').replace('className="px-atlas-space"', 'className={styles.field}')
    await writeFile(join(root, 'src/components/atlas.tsx'), atlas('Atlas'))
    await writeFile(join(root, 'src/components/mixed.tsx'), atlas('Mixed'))
    await writeFile(join(root, 'src/components/atlas.module.css'), '.field { padding-inline: var(--atlas-space); }')
    await writeFile(join(root, 'theme.css'), '@theme { --spacing-northwind-space: 8px; }')
    await writeFile(join(root, 'canon.generation.json'), JSON.stringify({ systems, targets: {
      'src/components/search.tsx': { system: 'northwind', stylesheets: [] },
      'src/components/atlas.tsx': { system: 'atlas', stylesheets: ['src/components/atlas.module.css'] },
      'src/components/mixed.tsx': { system: 'northwind', stylesheets: ['src/components/atlas.module.css'] },
    } }))
    await writeFile(join(root, 'canon.design-system.json'), JSON.stringify({
      $schema: 'https://canon.dev/schemas/design-system.v1.json', version: 1,
      tokens: ['theme.css'], components: ['src/components'], rules: ['canon.generation.json'], themes: ['light'],
      validation: { hardcodedVisualValues: 'approval', sharedComponentBypass: 'approval', unknownBehavioralValues: 'notice' },
    }))
    const git = (...args: string[]) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, stdio: 'pipe' })
    git('init')
    git('add', '.')
    git('-c', 'user.email=canon@example.test', '-c', 'user.name=Canon', 'commit', '-m', 'Add generated fixtures and reviewed contract')
    const { connection } = await (await post('repository/connect', { kind: 'local', path: root })).json()
    const { proposal } = await (await post('repository/discover', { connection })).json()
    await expect(await post('repository/approve', { connection, proposal, manifest: proposal.manifest })).toBeOK()
    const { components } = await (await post('repository/components', { connection })).json()
    const create = (name: string) => post('draft/create', { connection,
      componentId: components.find((component: { name: string }) => component.name === name).id })
    await expect(await create('Search')).toBeOK()
    await expect(await create('Atlas')).toBeOK()
    await writeFile(join(root, 'src/components/mixed.tsx'), output('Mixed', 'northwind'))
    const rejected = await create('Mixed')
    expect(rejected.status()).toBe(422)
    expect((await rejected.json()).error).toMatch(/foreign-component[\s\S]*foreign-token/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
