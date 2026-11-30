import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const command = fileURLToPath(new URL('./verify-design.mjs', import.meta.url))
const policy = { exceptions: [] }

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'canon-design-check-'))
  const git = (...args) => {
    const run = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
  }
  const write = (path, content) => {
    mkdirSync(join(root, path, '..'), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  git('init', '-q')
  write('src/index.css', '@theme { --color-card: white; --color-foreground: black; --radius-panel: 16px; }')
  write('scripts/design-policy.json', JSON.stringify(policy))
  write('src/lab/example.tsx', 'export const old = <div className="bg-[#456789]" />;\n')
  git('add', '.')
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Baseline')
  return { write, git, check: (...args) => spawnSync(process.execPath, [command, ...args], { cwd: root, encoding: 'utf8' }) }
}

test('rejects new literal colors while leaving existing ones outside the gate', () => {
  const project = fixture()
  project.write('src/lab/example.tsx', 'export const old = <div className="bg-[#456789]" />;\nexport const next = <div className="bg-[#abcdef]" />;\n')
  const result = project.check()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /src\/lab\/example\.tsx:2.*raw-visual.*#abcdef/)
  assert.doesNotMatch(result.stderr, /#456789/)
})

test('accepts semantic tokens, shared controls, and measured canvas geometry', () => {
  const project = fixture()
  project.write('src/lab/canvas.tsx', `export const Canvas = ({ width }) => (
    <section className="bg-card text-foreground rounded-panel gap-4" style={{ width }}>
      <Button>Fit</Button>
    </section>
  );`)
  const result = project.check()
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /1 changed interface files/)
})

test('rejects unknown theme tokens and raw shared-control replacements', () => {
  const project = fixture()
  project.write('src/lab/canvas.tsx', `export const Canvas = () => (
    <button className="bg-missing dark:text-red-500" style={{ borderColor: 'var(--missing)', padding: 13 }}>Fit</button>
  );`)
  const result = project.check()
  assert.equal(result.status, 1)
  for (const expected of [/unknown-token.*bg-missing/, /unknown-token.*text-red-500/, /unknown-token.*--missing/, /shared-control.*Button/, /raw-visual.*13/]) {
    assert.match(result.stderr, expected)
  }
})

test('checks static class and style constants used by the interface', () => {
  const project = fixture()
  project.write('src/lab/canvas.tsx', `const className = 'bg-[red]';
const style = { borderRadius: 17 };
export const Canvas = () => <div className={className} style={style} />;`)
  const result = project.check()
  assert.match(result.stderr, /canvas\.tsx:1.*raw-visual.*bg-\[red\]/)
  assert.match(result.stderr, /canvas\.tsx:2.*raw-visual.*17/)
})

test('accepts only the exact exception already approved on the base', () => {
  const project = fixture()
  const candidate = 'export const draft = <div className="rounded-[17px]" />;'
  project.write('src/lab/canvas.tsx', candidate)
  const rejected = project.check()
  const fingerprint = rejected.stderr.match(/\(([a-f0-9]{64})\)/)?.[1]
  assert.ok(fingerprint)
  project.write('scripts/design-policy.json', JSON.stringify({ exceptions: [{ fingerprint, ownerApproval: 'OWNER-1' }] }))
  assert.equal(project.check().status, 1, 'a change cannot approve its own exception')
  project.git('add', 'scripts/design-policy.json')
  project.git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Record approval')
  assert.equal(project.check().status, 0)
  project.write('src/lab/canvas.tsx', candidate.replace('17px', '18px'))
  assert.match(project.check().stderr, /raw-visual.*18px/)
})

test('accepts defined duration utilities and rejects unknown ones', () => {
  const project = fixture()
  project.write('src/index.css', '@theme { --transition-duration-product: 150ms; }')
  project.write('src/lab/motion.tsx', 'export const Motion = () => <div className="duration-product hover:duration-missing" />;')
  const result = project.check()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /unknown-token.*hover:duration-missing/)
  assert.doesNotMatch(result.stderr, /unknown-token.*duration-product/)
})

test('checks consecutive CSS declarations on one line', () => {
  const project = fixture()
  project.write('src/lab/example.css', '.example { display: flex; padding: 13px; color: var(--color-foreground); gap: 17px }')
  const result = project.check()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /example\.css:1.*raw-visual.*13px/)
  assert.match(result.stderr, /example\.css:1.*raw-visual.*17px/)
  assert.equal(result.stderr.trim().split('\n').length, 2)
})

test('checks typed inline style objects and typed style constants', () => {
  const project = fixture()
  project.write('src/lab/canvas.tsx', `const spacing = ({ padding: 13 } satisfies React.CSSProperties);
export const Canvas = () => <>
  <div style={{ color: '#abcdef' } as React.CSSProperties} />
  <div style={spacing as React.CSSProperties} />
  <div style={({ color: 'var(--color-foreground)' } satisfies React.CSSProperties)} />
</>;`)
  const result = project.check()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /canvas\.tsx:3.*raw-visual.*#abcdef/)
  assert.match(result.stderr, /canvas\.tsx:1.*raw-visual.*13/)
  assert.equal(result.stderr.trim().split('\n').length, 2)
})
