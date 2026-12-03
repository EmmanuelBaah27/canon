import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { connectRepository } from '../../repository/src/connect'
import { approveDesignSystemProposal, discoverDesignSystem } from '../../repository/src/design-system'
import { applyConnectedTypography, connectedTokens, connectedTypography, saveConnectedColor, saveConnectedTypography } from './connected-typography'
import { git } from './worktree'

it('previews four typography values and applies only to a review branch', async () => {
  const root = await mkdtemp(join(tmpdir(), 'canon-typography-test-'))
  try {
    const css = ':root {\n  --brand: #1455ee;\n  --space-control: 8px;\n  --font-size-base-regular: 14px;\n  --line-height-base-regular: 20px;\n  --font-weight-base-regular: 400;\n  --letter-spacing-base-regular: 0px;\n}\n.dark {\n  --brand: #99aaff;\n}\n'
    await writeFile(join(root, 'tokens.css'), css)
    await writeFile(join(root, 'internal.css'), ':root { --canon-only: #111; }\n')
    await git(root, ['init', '-b', 'main'])
    await git(root, ['add', 'tokens.css', 'internal.css'])
    await git(root, ['-c', 'user.name=Test', '-c', 'user.email=test@localhost', 'commit', '-m', 'Add text tokens'])
    const connection = await connectRepository({ kind: 'local', path: root })
    await expect(connectedTokens(connection)).rejects.toThrow(/approve the current design system/)
    const proposal = await discoverDesignSystem(connection)
    await approveDesignSystemProposal({ connection, proposal, manifest: proposal.manifest })
    const tokens = await connectedTokens(connection)
    expect(tokens.filter(({ name }) => name === '--brand')).toEqual([
      { name: '--brand', value: '#1455ee', path: 'tokens.css', dark: false },
      { name: '--brand', value: '#99aaff', path: 'tokens.css', dark: true },
    ])
    expect(tokens).toContainEqual({ name: '--space-control', value: '8px', path: 'tokens.css', dark: false })
    expect(tokens.some(({ name }) => name === '--canon-only')).toBe(false)
    expect(await connectedTypography(connection)).toEqual([{ name: 'base-regular', values: ['14px', '20px', '400', '0px'], paths: ['tokens.css'] }])
    const draft = await saveConnectedTypography(connection, 'base-regular', ['15px', '22px', '500', '0.02px'])
    expect(await readFile(join(root, 'tokens.css'), 'utf8')).toBe(css)
    expect((await git(root, ['branch', '--list'])).trim()).toBe('* main')
    const result = await applyConnectedTypography(connection, draft.id)
    expect(await git(root, ['show', `${result.branch}:tokens.css`])).toBe(css.replace('14px', '15px').replace('20px', '22px').replace('400', '500').replace(' 0px', ' 0.02px'))
    expect(await readFile(join(root, 'tokens.css'), 'utf8')).toBe(css)
    expect((await git(root, ['branch', '--show-current'])).trim()).toBe('main')
    await symlink('internal.css', join(root, 'CLAUDE.md'))
    await git(root, ['add', 'CLAUDE.md'])
    await git(root, ['-c', 'user.name=Test', '-c', 'user.email=test@localhost', 'commit', '-m', 'Add an unrelated symlink'])
    const reconnected = await connectRepository({ kind: 'local', path: root })
    const refreshed = await discoverDesignSystem(reconnected)
    await approveDesignSystemProposal({ connection: reconnected, proposal: refreshed, manifest: refreshed.manifest })
    expect(await connectedTokens(reconnected)).toEqual(tokens)
    await symlink('internal.css', join(root, 'tokens-shared.css'))
    await git(root, ['add', 'tokens-shared.css'])
    await git(root, ['-c', 'user.name=Test', '-c', 'user.email=test@localhost', 'commit', '-m', 'Add a shared CSS token link'])
    const linked = await connectRepository({ kind: 'local', path: root })
    const linkedProposal = await discoverDesignSystem(linked)
    await approveDesignSystemProposal({ connection: linked, proposal: linkedProposal, manifest: linkedProposal.manifest })
    expect(await connectedTokens(linked)).toContainEqual({ name: '--canon-only', value: '#111', path: 'tokens-shared.css', dark: false })
    await writeFile(join(root, 'tokens.css'), css.replace('--brand: #1455ee;', '--color-blue-500: #1455ee;'))
    await git(root, ['add', 'tokens.css'])
    await git(root, ['-c', 'user.name=Test', '-c', 'user.email=test@localhost', 'commit', '-m', 'Add a color primitive'])
    const colors = await connectRepository({ kind: 'local', path: root })
    const colorProposal = await discoverDesignSystem(colors)
    await approveDesignSystemProposal({ connection: colors, proposal: colorProposal, manifest: colorProposal.manifest })
    const colorDraft = await saveConnectedColor(colors, 'tokens.css', '--color-blue-500', '#1455ee', '#2477ff')
    const colorBranch = await applyConnectedTypography(colors, colorDraft.id)
    expect(await git(root, ['diff', '--name-only', 'HEAD', colorBranch.branch])).toBe('tokens.css\n')
    expect(await git(root, ['show', `${colorBranch.branch}:tokens.css`])).toContain('--color-blue-500: #2477ff;')
    expect(await readFile(join(root, 'tokens.css'), 'utf8')).toContain('--color-blue-500: #1455ee;')
    const before = 'oklch(from var(--color-blue-500) l c h / 0.09)'
    const after = 'oklch(from var(--color-blue-500) l c h / 12.5%)'
    const translucent = css.replace('--brand: #1455ee;', `--color-blue-500: #1455ee;\n  --color-border: ${before};`)
      .replace('--brand: #99aaff;', '--color-border: oklch(from var(--color-blue-500) l c h / 0.075);')
    await writeFile(join(root, 'tokens.css'), translucent)
    await git(root, ['add', 'tokens.css'])
    await git(root, ['-c', 'user.name=Test', '-c', 'user.email=test@localhost', 'commit', '-m', 'Add translucent borders'])
    const borderSource = await connectRepository({ kind: 'local', path: root })
    const borderProposal = await discoverDesignSystem(borderSource)
    await approveDesignSystemProposal({ connection: borderSource, proposal: borderProposal, manifest: borderProposal.manifest })
    await expect(saveConnectedColor(borderSource, 'tokens.css', '--color-border', before,
      'oklch(from var(--color-blue-500) l c h / 101%)')).rejects.toThrow('Opacity must be between 0% and 100%')
    const opacityDraft = await saveConnectedColor(borderSource, 'tokens.css', '--color-border', before, after)
    const opacityBranch = await applyConnectedTypography(borderSource, opacityDraft.id)
    expect(await git(root, ['show', `${opacityBranch.branch}:tokens.css`])).toBe(translucent.replace(before, after))
    expect(await readFile(join(root, 'tokens.css'), 'utf8')).toBe(translucent)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}, 20_000)
