import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { pinnedText, planDraftSourceEdits, planSourceEdits, sourceApprovals, visualDraft } from './source-approval.ts'

test('keeps a generic component edit in review, then applies the exact patch and token once', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'canon-source-review-')))
  const git = (...args: string[]) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, encoding: 'utf8', stdio: 'pipe' })
  const path = 'notice.tsx'
  const theme = '@theme inline {\n  --color-panel: #ffffff;\n  --color-line: gray;\n  --color-gray-500: gray;\n}\n:root { --primitive-purple-700: #6d28d9; }\n'
  const before = 'export function Notice() { return <div className="border border-line bg-panel" /> }'
  try {
    git('init')
    writeFileSync(join(root, path), before)
    writeFileSync(join(root, 'theme.css'), theme)
    git('add', path, 'theme.css')
    git('-c', 'user.email=canon@example.test', '-c', 'user.name=Canon', 'commit', '-m', 'Add shared notice')
    const commit = git('rev-parse', 'HEAD').trim()
    const source = pinnedText(root, commit, path)
    const rawPrimitive = planSourceEdits({
      root, commit, path, source, editedSource: source, tokenPaths: ['theme.css'], name: 'Notice', configuration: {},
      values: { tryBackgroundColor: 'primitive-purple-700', backgroundProposal: { primitive: 'primitive-purple-700' } },
    })
    expect(rawPrimitive.find(({ path }) => path === 'theme.css')?.after)
      .toContain('--color-notice-background: var(--primitive-purple-700);')
    const reusedRole = planSourceEdits({
      root, commit, path, source, editedSource: source, tokenPaths: ['theme.css'], name: 'Notice', configuration: {},
      values: { tryBackgroundColor: 'primitive-purple-700', tryBackgroundOpacity: 12.5, useBackgroundSemantic: 'panel',
        backgroundProposal: { primitive: 'primitive-purple-700' } },
    })
    expect(reusedRole).toHaveLength(1)
    expect(reusedRole[0].after).toContain('bg-panel/[12.5%]')
    const opacityOnly = planSourceEdits({
      root, commit, path, source, editedSource: source, tokenPaths: ['theme.css'], name: 'Notice', configuration: {},
      values: { tryBackgroundOpacity: 0 },
    })
    expect(opacityOnly[0].after).toContain('bg-panel/0')
    const changes = planSourceEdits({
      root, commit, path, source, editedSource: source, tokenPaths: ['theme.css'], name: 'Notice', configuration: {},
      values: { borderWidth: '2', tryBackgroundColor: 'gray-500', backgroundProposal: { primitive: 'gray-500' } },
    })
    const approvals = sourceApprovals()
    const review = approvals.prepare(root, 'notice-draft', 3, changes)
    expect(readFileSync(join(root, path), 'utf8')).toBe(before)
    expect(readFileSync(join(root, 'theme.css'), 'utf8')).toBe(theme)
    expect(review.files[0].diff).toContain('border-2 border-line bg-notice-background')
    expect(() => approvals.apply(review.id, 'notice-draft', 4)).toThrow(/draft changed/i)
    writeFileSync(join(root, path), before + '\n// unrelated edit\n')
    expect(() => approvals.apply(review.id, 'notice-draft', 3)).toThrow(/source changed/i)
    expect(readFileSync(join(root, 'theme.css'), 'utf8')).toBe(theme)
    writeFileSync(join(root, path), before)
    expect(approvals.apply(review.id, 'notice-draft', 3)).toEqual([path, 'theme.css'])
    expect(approvals.apply(review.id, 'notice-draft', 3)).toEqual([path, 'theme.css'])
    expect(readFileSync(join(root, path), 'utf8')).toContain('border-2 border-line bg-notice-background')
    expect(readFileSync(join(root, 'theme.css'), 'utf8')).toContain('--color-notice-background: var(--color-gray-500);')
    expect(git('diff', '--cached', '--name-only')).toBe('')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('maps a non-color edit to a declared token and labels an exact-value fallback', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'canon-visual-token-review-')))
  const git = (...args: string[]) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, encoding: 'utf8', stdio: 'pipe' })
  const path = 'button.tsx'
  const source = 'export function Button() { return <button className="rounded-md bg-panel/100">Button</button> }\n'
  const theme = '@import "tailwindcss";\n@theme {\n  --color-panel: black;\n  --radius-sm: 4px;\n  --radius-md: 8px;\n  --radius-lg: 12px;\n}\n'
  try {
    git('init')
    writeFileSync(join(root, path), source)
    writeFileSync(join(root, 'theme.css'), theme)
    git('add', path, 'theme.css')
    git('-c', 'user.email=canon@example.test', '-c', 'user.name=Canon', 'commit', '-m', 'Add Button')
    const commit = git('rev-parse', 'HEAD').trim()
    const range = { start: 0, end: source.length }
    const controls = visualDraft(source, theme, {}, {}, range).controls
    const radius = controls.find(({ label }) => label === 'Radius')!
    const opacity = controls.find(({ label }) => label === 'Opacity')!
    const values = { visualSlots: { [radius.id]: 'rounded-sm', [opacity.id]: 'bg-panel/50' },
      [`useVisualToken:${radius.id}`]: 'radius-lg' }
    const plan = planDraftSourceEdits({ root, commit, path, source, editedSource: source, tokenPaths: ['theme.css'] },
      [{ name: 'Button', values, configuration: {}, range }])
    expect(plan.visualTokenChoices).toEqual(expect.arrayContaining([
      expect.objectContaining({ property: 'Radius', exactValue: 'rounded-sm', options: expect.arrayContaining([
        { name: 'radius-lg', utility: 'rounded-lg', value: '12px' },
      ]) }),
      expect.objectContaining({ property: 'Opacity', exactValue: 'bg-panel/50', options: [] }),
    ]))
    expect(plan.changes[0].after).toContain('rounded-lg bg-panel/50')
    const approvals = sourceApprovals()
    const review = approvals.prepare(root, 'button-draft', 1, plan.changes)
    expect(approvals.apply(review.id, 'button-draft', 1)).toEqual([path])
    expect(readFileSync(join(root, path), 'utf8')).toContain('rounded-lg bg-panel/50')
  } finally { rmSync(root, { recursive: true, force: true }) }
})
