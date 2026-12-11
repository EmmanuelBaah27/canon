import type { SourceDraft } from './source-draft'
import { workbenchValues } from './workbench-selection'
import { importHistory } from './import-revision-history'
import importRevisions from './import-revisions.json'

export function reviewTargets(draft: SourceDraft) {
  const scopes = [{ choices: {}, values: draft.values }]
  for (const [key] of Object.entries(draft.values)) {
    if (!key.startsWith('workbench-config:')) continue
    try {
      scopes.push({ choices: Object.fromEntries(JSON.parse(key.slice('workbench-config:'.length))),
        values: workbenchValues(draft.values, key) })
    } catch { continue }
  }
  const hasCandidate = (values: Record<string, unknown>) =>
    typeof values.borderVisible === 'boolean' || typeof values.borderWidth === 'string' || typeof values.borderColor === 'string'
    || Object.entries(workbenchValues(values, 'visualSlots')).some(([id, value]) => value !== id.slice(id.indexOf(':') + 1))
    || ['Border', 'Background', 'Text', 'Icon'].some((property) => {
      if (typeof values[`try${property}Opacity`] === 'number') return true
      const shade = values[`try${property}Color`]
      return typeof shade === 'string' && shade !== 'current'
    })
  return scopes.flatMap(({ choices, values }) => {
    const exportName = draft.manifest.source.exportName
    const part = exportName === 'DropdownMenu' ? 'DropdownMenuItem' : exportName
    const inner = Object.keys(workbenchValues(values, 'layerEdits')).flatMap((slot) => {
      const layer = workbenchValues(workbenchValues(values, 'layerEdits'), slot)
      return hasCandidate(layer) ? [{ part, slot, choices, values: layer }] : []
    })
    const content = workbenchValues(values, 'workbenchContent')
    return [
      ...inner,
      ...(hasCandidate(values) ? [{ part, choices, values }] : []),
      ...(exportName === 'DropdownMenu' && hasCandidate(content) ? [{ part: 'DropdownMenuContent', choices, values: content }] : []),
    ]
  })
}

export function reviewBase(draft: SourceDraft, revision?: string, targets = reviewTargets(draft)) {
  return JSON.stringify([draft.id, revision, targets])
}

export function hasUnappliedEdits(draft: SourceDraft, revision = activeImportRevision(draft), targets = reviewTargets(draft)) {
  return Boolean(revision || targets.length) && draft.appliedReviewBase !== reviewBase(draft, revision, targets)
}

function activeImportRevision(draft: SourceDraft) {
  const { path, exportName } = draft.manifest.source
  const history = importHistory(importRevisions, {
    path, exportName, draftId: draft.id, commit: draft.designSystemCommit, repositoryId: draft.repositoryId,
  })
  return history[importRevisionIndex(draft.id, history)]?.id
}

export function importRevisionIndex(draftId: string | undefined, history: readonly { id: string }[], selection?: string) {
  const head = history.at(-1)
  if (!draftId || !head) return -1
  const stored = selection ?? sessionStorage.getItem(`canon.import-history.${draftId}.${head.id}`)
  if (stored === 'base' || (stored == null && sessionStorage.getItem(`canon.import-edit.${draftId}.${head.id}`) === 'undone')) return -1
  const index = history.findIndex((entry) => entry.id === stored)
  return index >= 0 ? index : history.length - 1
}
