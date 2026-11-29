import { expect, it } from 'vitest'
import { applyImportHistory, importHistory, type ImportedRevision } from './import-revision-history'
import { discoverColorEditors } from './visual-source'

it('derives editors at each point in a Button history and isolates other drafts', () => {
  const target = { path: 'button.tsx', exportName: 'Button', draftId: 'draft-a', commit: 'abc' }
  const revisions: ImportedRevision[] = [
    { ...target, id: 'stroke', label: 'stroke', patches: [{ before: 'text-foreground', after: 'text-foreground border border-ring' }] },
    { ...target, id: 'fill', label: 'background', patches: [{ before: 'border border-ring', after: 'border border-ring bg-accent' }] },
    { ...target, id: 'remove', label: 'remove stroke', patches: [{ before: 'border border-ring bg-accent', after: 'bg-accent' }] },
  ]
  const css = '@theme { --color-ring: red; --color-foreground: black; --color-accent: blue; }'
  const original = '<button className="text-foreground">Save</button>'
  const history = importHistory(revisions, target)
  const inspect = (id: string) => discoverColorEditors(applyImportHistory(original, history, id), css)
  expect(inspect('fill')).toMatchObject({ original: 'border-ring', width: 1, colors: { Background: 'accent', Text: 'foreground' } })
  expect(inspect('remove')).toMatchObject({ original: undefined, colors: { Background: 'accent', Text: 'foreground' } })
  expect(inspect('stroke')?.colors.Background).toBeUndefined()
  expect(importHistory(revisions, { ...target, draftId: 'draft-b' })).toEqual([])
  expect(importHistory(revisions, { ...target, commit: 'changed' })).toEqual([])
  expect(() => applyImportHistory('changed source', history, 'fill')).toThrow(/does not match one location/)
})
