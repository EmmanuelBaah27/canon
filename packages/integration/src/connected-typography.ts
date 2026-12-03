import { randomUUID } from 'node:crypto'
import type { RepositoryConnection } from '@canon/core'
import { parseCssSource } from '@canon/repository'
import { assertActiveRepository, getRepositorySource } from '../../repository/src/connect'
import { getApprovedDesignSystem, readApprovedCssTokens } from '../../repository/src/design-system'
import { spans, type IntegrationProposal } from './approval'
import { git, isolatedWorktree, publishBranch } from './worktree'
import { assertApprovedTree } from './verify'

const prefixes = ['font-size', 'line-height', 'font-weight', 'letter-spacing']
const suffixes = ['', '--line-height', '--font-weight', '--letter-spacing']
const drafts = new Map<string, { proposal: IntegrationProposal; style: string; kind: 'typography' | 'color' }>()
const applying = new Set<string>()

async function sourceTokenFiles(connection: RepositoryConnection) {
  const source = await getRepositorySource(connection)
  const approved = getApprovedDesignSystem(connection.id)
  if (!approved || approved.sourceCommit !== source.commit || (await git(source.root, ['rev-parse', 'HEAD'])).trim() !== source.commit) {
    throw new Error('Reconnect and approve the current design system before viewing its tokens')
  }
  const files = await readApprovedCssTokens(connection)
  return { source, files }
}

export async function connectedTokens(connection: RepositoryConnection) {
  const { files } = await sourceTokenFiles(connection)
  return files.flatMap(({ path, css }) => parseCssSource(css, true).declarations
    .filter(({ property }) => property.startsWith('--'))
    .map(({ property, value, scopes }) => ({ name: property, value, path,
      dark: scopes?.some((scope) => /(?:^|[^\w-])\.dark(?![\w-])|prefers-color-scheme\s*:\s*dark\b|\[data-theme\s*=\s*["\']?dark\b/.test(scope)) ?? false })))
}

async function sourceStyles(connection: RepositoryConnection) {
  const { source, files } = await sourceTokenFiles(connection)
  const contents = new Map(files.filter(({ path, target }) => path === target).map(({ path, css }) => [path, css]))
  const declarations = new Map<string, ReturnType<typeof spans>>()
  for (const [path, css] of contents) {
    for (const span of spans(path, css)) {
      if (!/^(?:--font-size-|--line-height-|--font-weight-|--letter-spacing-|--text-)/.test(span.property)) continue
      const occurrences = declarations.get(span.property) ?? []
      occurrences.push(span)
      declarations.set(span.property, occurrences)
    }
  }
  const styles = new Map<string, ReturnType<typeof spans>>()
  for (const property of declarations.keys()) {
    const match = /^--(font-size|text)-([\w-]+)$/.exec(property)
    if (!match || match[2].includes('--')) continue
    const [, format, name] = match
    const keys = format === 'text' ? suffixes.map((suffix) => property + suffix) : prefixes.map((prefix) => `--${prefix}-${name}`)
    const matches = keys.map((key) => declarations.get(key) ?? [])
    if (matches.every((group) => group.length === 1)) styles.set(name, matches.flat())
  }
  return { source, contents, styles }
}

export async function connectedTypography(connection: RepositoryConnection) {
  const { styles } = await sourceStyles(connection)
  return [...styles].map(([name, fields]) => ({ name, values: fields.map(({ token }) => token), paths: [...new Set(fields.map(({ path }) => path))] }))
}

export async function saveConnectedTypography(connection: RepositoryConnection, style: string, values: unknown) {
  if (!Array.isArray(values) || values.length !== 4 || !values.every((value) => typeof value === 'string' && /^(?:-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em|%)?|normal|var\(--[\w-]+\))$/.test(value))) {
    throw new Error('Use numeric typography values, normal, or an existing CSS token reference')
  }
  const { source, contents, styles } = await sourceStyles(connection)
  const fields = styles.get(style)
  if (!fields) throw new Error('This text style does not have four unique source declarations')
  return saveTokenDraft(connection, source, contents, style, 'typography', fields, values)
}

const reference = /^var\(\s*(--[\w-]+)\s*\)$/
const translucentReference = /^oklch\(from var\(\s*(--[\w-]+)\s*\) l c h \/ ((?:\d+(?:\.\d+)?|\.\d+)%?)\)$/
function isPrimitiveName(name: string) {
  return /^--primitive-/.test(name) || /^--color-[\w-]+-(?:\d+|white|black)(?:-alpha)?$/.test(name)
}
function isLiteralColor(value: string) {
  return /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)
    || /^(?:oklch|oklab|rgb|rgba|hsl|hsla)\([\d.,%+\- /a-z]+\)$/i.test(value)
}

export async function saveConnectedColor(connection: RepositoryConnection, path: string, name: string, before: string, value: string) {
  const { source, files } = await sourceTokenFiles(connection)
  const contents = new Map(files.filter((file) => file.path === file.target).map((file) => [file.path, file.css]))
  const css = contents.get(path)
  if (css === undefined) throw new Error('Choose a regular approved CSS source file')
  const fields = spans(path, css).filter((field) => field.property === name && field.token === before)
  if (fields.length !== 1) throw new Error('This color does not have a unique matching CSS declaration')
  if (isLiteralColor(before)) {
    if (!isLiteralColor(value)) throw new Error('Enter a hex, RGB, HSL, or OKLCH color')
    if (!isPrimitiveName(name)) {
      if (!/^--[\w-]+$/.test(name)) throw new Error('Invalid color token name')
      const field = fields[0]
      const declarationStart = css.lastIndexOf('\n', field.start) + 1
      const prefix = css.slice(declarationStart, field.start)
      if (prefix.trim() !== `${name}:`) throw new Error('This color declaration must be on its own line before extracting a primitive')
      const indent = /^\s*/.exec(prefix)?.[0] ?? ''
      const base = `--primitive-${name.slice(2)}`
      const existing = new Set(files.flatMap((file) => parseCssSource(file.css).declarations.map(({ property }) => property)))
      let primitive = base
      for (let index = 2; existing.has(primitive); index++) primitive = `${base}-${index}`
      if (before === value) throw new Error('Change the color before saving')
      const after = css.slice(0, declarationStart) + `${indent}${primitive}: ${value};\n` + css.slice(declarationStart, field.start)
        + `var(${primitive})` + css.slice(field.end)
      return stageTokenDraft(connection, source, name, 'color', [{ path, before: css, after }], [before], [value])
    }
  } else {
    const translucent = translucentReference.test(before)
    const replacement = (translucent ? translucentReference : reference).exec(value)
    if ((!translucent && !reference.test(before)) || !replacement) {
      throw new Error('Choose a primitive without changing the type of color expression')
    }
    const alpha = replacement[2]
    if (alpha && parseFloat(alpha) > (alpha.endsWith('%') ? 100 : 1)) {
      throw new Error('Opacity must be between 0% and 100%')
    }
    const target = replacement[1]
    if (!target || target === name || !isPrimitiveName(target)) throw new Error('Choose a color primitive from this design system')
    const matches = files.flatMap((file) => parseCssSource(file.css).declarations).filter(({ property }) => property === target)
    if (!matches.length || matches.some(({ value }) => !isLiteralColor(value))) throw new Error('The target must be a defined color primitive')
  }
  return saveTokenDraft(connection, source, contents, name, 'color', fields, [value])
}

async function saveTokenDraft(connection: RepositoryConnection, source: Awaited<ReturnType<typeof getRepositorySource>>, contents: Map<string, string>, style: string, kind: 'typography' | 'color', fields: ReturnType<typeof spans>, values: string[]) {
  const changes = [...new Set(fields.map(({ path }) => path))].flatMap((path) => {
    const before = contents.get(path)!
    const after = fields.map((field, index) => ({ ...field, value: values[index] as string })).filter((field) => field.path === path)
      .sort((a, b) => b.start - a.start).reduce((css, { start, end, value }) => css.slice(0, start) + value + css.slice(end), before)
    return before === after ? [] : [{ path, before, after }]
  })
  return stageTokenDraft(connection, source, style, kind, changes, fields.map(({ token }) => token), values)
}

async function stageTokenDraft(connection: RepositoryConnection, source: Awaited<ReturnType<typeof getRepositorySource>>, style: string, kind: 'typography' | 'color', changes: IntegrationProposal['changes'], before: string[], values: string[]) {
  if (!changes.length) throw new Error('Change at least one value before saving')
  const id = randomUUID()
  const sourceRef = (await git(source.root, ['symbolic-ref', 'HEAD'])).trim()
  if (!/^refs\/heads\/[\w./-]+$/.test(sourceRef)) throw new Error('The connected source needs a named branch')
  const proposal: IntegrationProposal = {
    id, draftId: id, draftRevision: 0, sourceCommit: source.commit, sourceRef,
    destinationRepositoryId: connection.id, destinationName: connection.name, baseRef: sourceRef, baseCommit: source.commit,
    branchName: `canon/${kind}-${id.slice(0, 12)}`, changes, verification: { commands: [], notices: [] },
  }
  drafts.set(id, { proposal, style, kind })
  return { id, paths: changes.map(({ path }) => path), values, before }
}

export async function applyConnectedTypography(connection: RepositoryConnection, id: string) {
  const draft = drafts.get(id)
  if (!draft || draft.proposal.destinationRepositoryId !== connection.id) throw new Error('Save the token again before applying')
  if (applying.has(id)) throw new Error('This token is already being applied')
  applying.add(id)
  try {
    const { proposal } = draft
    const { source, contents } = await sourceStyles(connection)
    if (source.commit !== proposal.sourceCommit) throw new Error('The source changed after Save. Review and save again.')
    if (proposal.changes.some(({ path, before }) => contents.get(path) !== before)) throw new Error('The approved token files changed after Save')
    const commit = await isolatedWorktree(source.root, proposal, async (root) => {
      await git(root, ['add', '--', ...proposal.changes.map(({ path }) => path)])
      await assertApprovedTree(root, proposal, (await git(root, ['write-tree'])).trim(), { allowUnchangedLinks: true })
      await git(root, ['-c', 'user.name=Canon', '-c', 'user.email=canon@localhost', 'commit', '-m', `Update ${draft.kind}: ${draft.style}`])
      const commit = (await git(root, ['rev-parse', 'HEAD'])).trim()
      await assertApprovedTree(root, proposal, commit, { allowUnchangedLinks: true })
      await publishBranch(source.root, root, proposal, commit, async () => ({
        assertCurrent: () => assertActiveRepository(connection.id, source.root),
        release: () => {},
      }))
      return commit
    })
    drafts.delete(id)
    return { branch: proposal.branchName, commit }
  } finally {
    applying.delete(id)
  }
}
