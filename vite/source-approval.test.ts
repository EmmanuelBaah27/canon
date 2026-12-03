import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { pinnedText, planSourceEdits, sourceApprovals } from './source-approval.ts'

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
