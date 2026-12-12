import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('./verify-workflow.mjs', import.meta.url))

test('checks only new non-merge commits and reports missing issue references', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'canon-workflow-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, encoding: 'utf8' }).trim()
  git('init', '-qb', 'main')
  git('commit', '--allow-empty', '-qm', 'Historical commit')
  const base = git('rev-parse', 'HEAD')
  const check = () => spawnSync(process.execPath, [script, base], { cwd, encoding: 'utf8' })
  git('switch', '-qc', 'feature')
  git('commit', '--allow-empty', '-qm', 'Implement workflow', '-m', 'Refs APF-109')
  git('switch', '-q', 'main')
  git('merge', '--no-ff', '-qm', 'Merge feature', 'feature')
  const accepted = check()
  assert.equal(accepted.status, 0, accepted.stderr)
  git('commit', '--allow-empty', '-qm', 'Untracked change')
  const rejected = check()
  assert.equal(rejected.status, 1)
  assert.match(rejected.stderr, new RegExp(git('rev-parse', '--short', 'HEAD') + ' Untracked change'))
})

test('accepts CAN keys and keeps accepting historical APF keys', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'canon-workflow-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, encoding: 'utf8' }).trim()
  git('init', '-qb', 'main')
  git('commit', '--allow-empty', '-qm', 'Historical commit')
  const base = git('rev-parse', 'HEAD')
  const check = () => spawnSync(process.execPath, [script, base], { cwd, encoding: 'utf8' })
  git('commit', '--allow-empty', '-qm', 'CAN-12 Promote components')
  git('commit', '--allow-empty', '-qm', 'Restyle catalog', '-m', 'Refs APF-129')
  const accepted = check()
  assert.equal(accepted.status, 0, accepted.stderr)
  git('commit', '--allow-empty', '-qm', 'CAN-0 is not an issue')
  const rejected = check()
  assert.equal(rejected.status, 1)
  assert.match(rejected.stderr, /CAN-###/)
})
