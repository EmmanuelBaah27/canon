export type ImportedRevision = {
  id: string
  path: string
  exportName: string
  draftId?: string
  commit?: string
  repositoryId?: string
  label: string
  patches: readonly { before: string; after: string }[]
}

export type ImportedTarget = { path?: string; exportName?: string; draftId?: string; commit?: string; repositoryId?: string }

export function importHistory(revisions: readonly ImportedRevision[], target: ImportedTarget) {
  return revisions.filter((entry) => entry.path === target.path && entry.exportName === target.exportName
    && (entry.repositoryId === undefined || entry.repositoryId === target.repositoryId)
    && (entry.draftId === undefined || entry.draftId === target.draftId)
    && (entry.commit === undefined || entry.commit === target.commit))
}

export function applyImportHistory(source: string, history: readonly ImportedRevision[], revision: string) {
  const index = history.findIndex((entry) => entry.id === revision)
  if (index < 0) throw new Error('This chat revision does not belong to the imported draft.')
  const classes = /^[\w-]+(?: [\w-]+)*$/
  for (const entry of history.slice(0, index + 1)) {
    for (const { before, after } of entry.patches) {
      if (!classes.test(before) || (after && !classes.test(after))) {
        throw new Error(`Chat edit “${entry.label}” must replace a static class list.`)
      }
      const anchor = new RegExp(`(?<=[\\s"'])${before}(?=[\\s"'])`, 'g')
      if ([...source.matchAll(anchor)].length !== 1) throw new Error(`Chat edit “${entry.label}” does not match one location in the pinned source.`)
      source = source.replace(anchor, after)
    }
  }
  return source
}
