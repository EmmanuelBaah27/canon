import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { acceptGeneratedComponent, stageExactGeneratedEdit, verifyGeneratedComponent, type ApprovedGenerationSystem, type GeneratedComponentArtifact } from './generation-compliance'

const behavior = ['search', 'arrow-navigation', 'commit', 'dismiss'] as const
const northwind: ApprovedGenerationSystem = {
  id: 'northwind', components: [{ module: '@northwind/ui/command', exportName: 'Command', behaviors: behavior }],
  tokens: ['px-space-field', 'px-space-field-compact'], tokenNamespaces: ['space-'], stylingTool: 'utility-classes',
  requiredLayers: ['slot:field', 'state:open', 'state:closed'], requiredBehaviors: behavior,
}
const atlas: ApprovedGenerationSystem = {
  id: 'atlas', components: [{ module: '@atlas/components/select', exportName: 'Select', behaviors: behavior }],
  tokens: ['--atlas-field-space'], tokenNamespaces: ['--atlas-'], stylingTool: 'css-module',
  requiredLayers: ['slot:field', 'state:open', 'state:closed'], requiredBehaviors: behavior,
}
const systems = [northwind, atlas]
const northwindSelect: GeneratedComponentArtifact = { files: { 'SearchableSelect.tsx': `import { Command } from '@northwind/ui/command'
export function SearchableSelect(){return <Command><Command.Input data-slot="field" className="px-space-field"/><Command.List data-state="open"/><Command.Empty data-state="closed"/></Command>}` } }
const atlasSelect: GeneratedComponentArtifact = { files: {
  'SearchableSelect.tsx': `import { Select } from '@atlas/components/select'
import styles from './SearchableSelect.module.css'
export function SearchableSelect(){return <Select><Select.Field data-slot="field" className={styles.field}/><Select.Options data-state="open"/><Select.Empty data-state="closed"/></Select>}`,
  'SearchableSelect.module.css': `.field { padding-inline: var(--atlas-field-space); }`,
} }

describe('two-system generated component acceptance', () => {
  it('checks agent output at the command-line entry point for both systems', () => {
    const temp = mkdtempSync(join(tmpdir(), 'canon-generation-check-'))
    try {
      const contracts = join(temp, 'approved.json')
      const candidate = join(temp, 'candidate.json')
      writeFileSync(contracts, JSON.stringify(systems))
      const root = fileURLToPath(new URL('../../../', import.meta.url))
      const check = (id: string, output: GeneratedComponentArtifact) => {
        writeFileSync(candidate, JSON.stringify(output))
        return spawnSync(process.execPath, ['scripts/check-generated.mjs', contracts, id, candidate],
          { cwd: root, encoding: 'utf8' })
      }
      for (const [id, output] of [['northwind', northwindSelect], ['atlas', atlasSelect]] as const) {
        const accepted = check(id, output)
        expect(accepted.status, accepted.stderr).toBe(0)
        expect(JSON.parse(accepted.stdout)).toMatchObject({ accepted: true, system: id })
      }
      const rejected = check('northwind', atlasSelect)
      expect(rejected.status).toBe(1)
      expect(rejected.stderr).toContain('foreign-component')
      expect(rejected.stderr).toContain('foreign-token')
    } finally {
      rmSync(temp, { recursive: true, force: true })
    }
  }, 20_000)
  it('accepts the same behavior and layers through each system approved primitive', () => {
    expect(acceptGeneratedComponent(northwind, northwindSelect, systems)).toBe(northwindSelect)
    expect(acceptGeneratedComponent(atlas, atlasSelect, systems)).toBe(atlasSelect)
  })
  it('blocks a mixed-system artifact at the generation boundary', () => {
    const mixed = { files: { 'SearchableSelect.tsx': northwindSelect.files['SearchableSelect.tsx']
      .replace('@northwind/ui/command', '@atlas/components/select').replace('px-space-field', '--atlas-field-space') } }
    expect(() => acceptGeneratedComponent(northwind, mixed, systems)).toThrow(/foreign-component[\s\S]*foreign-token/)
  })
  it('blocks generated source that fails lint or renders any unapproved import', () => {
    const lintFailure = { files: { 'SearchableSelect.tsx': northwindSelect.files['SearchableSelect.tsx'] + '\nconst unused = 1' } }
    expect(() => acceptGeneratedComponent(northwind, lintFailure, systems)).toThrow(/lint-failed/)
    const unapproved = { files: { 'SearchableSelect.tsx': `import { Command } from '@northwind/ui/command'
import { Other } from '@atlas/components/other'
export const SearchableSelect=()=> <Command><Command.Input data-slot="field" className="px-space-field"/><Command.List data-state="open"/><Command.Empty data-state="closed"/><Other/></Command>` } }
    expect(() => acceptGeneratedComponent(northwind, unapproved, systems)).toThrow(/foreign-component/)
  })
  it('ignores comments and blocks unused imports, raw controls, local barrels, and same-prefix tokens', () => {
    const bypass = { files: { 'SearchableSelect.tsx': `import { Command } from '@northwind/ui/command'
// @atlas/components/select --atlas-field-space data-state="open"
import { Wrapped } from './barrel'
const foreign = import('@atlas/components/select')
export const SearchableSelect=()=> <select data-slot="field" className="px-space-field-dense"><option>One</option></select>` } }
    expect(verifyGeneratedComponent(northwind, bypass, systems).map(({ code }) => code)).toEqual(expect.arrayContaining([
      'foreign-component', 'missing-component-reuse', 'component-bypass', 'unproven-local-barrel', 'unapproved-token', 'missing-layer', 'missing-behavior',
    ]))
  })
  it('accepts one exact approved field-padding diff and rejects an invented value', () => {
    const staged = stageExactGeneratedEdit(northwindSelect.files, 'SearchableSelect.tsx', 'px-space-field', 'px-space-field-compact')
    expect(staged.diff).toContain('- px-space-field\n+ px-space-field-compact')
    expect(() => acceptGeneratedComponent(northwind, { files: staged.files }, systems)).not.toThrow()
    const invented = stageExactGeneratedEdit(northwindSelect.files, 'SearchableSelect.tsx', 'px-space-field', 'px-space-field-dense')
    expect(() => acceptGeneratedComponent(northwind, { files: invented.files }, systems)).toThrow(/unapproved-token/)
    expect(atlasSelect.files['SearchableSelect.module.css']).toContain('var(--atlas-field-space)')
  })
})
