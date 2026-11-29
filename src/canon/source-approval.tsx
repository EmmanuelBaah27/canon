import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { SourceDraft } from './source-draft'
import { workbenchValues } from './workbench-selection'

type Review = {
  id?: string
  applyBlocked?: string
  files: { path: string; diff: string }[]
  semanticTokens?: { name: string; value: string }[]
}

async function request<T>(action: string, payload: object): Promise<T> {
  const response = await fetch('/__lab/draft/' + action, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Could not finish source approval.')
  return result as T
}

function reviewTargets(draft: SourceDraft) {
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
      const proposal = workbenchValues(values, property.toLowerCase() + 'Proposal')
      return typeof proposal.primitive === 'string' && proposal.primitive === values[`try${property}Color`]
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

export function SourceApproval({ draft, sourceRevision }: { draft: SourceDraft; sourceRevision?: string }) {
  const [open, setOpen] = useState(false)
  const [review, setReview] = useState<{ result: Review; fingerprint: string }>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [applied, setApplied] = useState('')
  const targets = reviewTargets(draft)
  const identity = { draftId: draft.id, draftRevision: draft.revision }
  const fingerprint = JSON.stringify([identity, sourceRevision, targets])
  const payload = targets.length || sourceRevision ? JSON.stringify({
    ...identity, componentId: draft.manifest.id, commit: draft.designSystemCommit, targets, sourceRevision,
  }) : ''
  const currentReview = review?.fingerprint === fingerprint && fingerprint !== applied ? review.result : undefined

  useEffect(() => {
    if (!payload || fingerprint === applied || busy) return
    let active = true
    setError('')
    try {
      const stored = JSON.parse(sessionStorage.getItem('canon.connected-repository') ?? 'null')
      if (stored?.connection?.id !== draft.repositoryId) {
        setError('Reconnect the design system for this draft before reviewing changes.')
        return
      }
      void request<Review>('review-source', { ...JSON.parse(payload), connection: stored.connection }).then((result) => {
        if (active) setReview({ result, fingerprint })
      }, (cause: Error) => { if (active) setError(cause.message) })
    } catch (cause) { setError((cause as Error).message) }
    return () => { active = false }
  }, [payload, fingerprint, applied, busy, draft.repositoryId])

  async function apply() {
    if (!currentReview?.id || !currentReview.files.length) return
    setBusy(true)
    setError('')
    try {
      await request<{ files: string[] }>('apply-source', {
        ...identity, proposalId: currentReview.id, confirmation: 'Approve and apply',
      })
      setApplied(fingerprint)
      setReview(undefined)
      setMessage('Applied to the shared source in your local checkout.')
    } catch (cause) { setError((cause as Error).message) }
    finally { setBusy(false) }
  }

  if (!open && (!payload || fingerprint === applied || (!currentReview?.files.length && !error))) return null
  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next)
      if (!next) setMessage('')
    }}>
      <DialogTrigger asChild><Button size="sm">Review edits</Button></DialogTrigger>
      <DialogContent>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
          <DialogTitle>Review shared source edits</DialogTitle>
          <DialogDescription>Review the pending source changes across this draft before applying them to the connected checkout.</DialogDescription>
          {busy && <p role="status" className="text-sm text-muted-foreground">Working on the source patch…</p>}
          {(error || currentReview?.applyBlocked) && <p role="alert" className="text-sm text-destructive">{error || currentReview?.applyBlocked}</p>}
          {message && <p role="status" className="text-sm text-foreground">{message}</p>}
          {Boolean(currentReview?.semanticTokens?.length) && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Proposed semantic tokens</h3>
              <ul className="font-mono text-xs">
                {currentReview?.semanticTokens?.map(({ name, value }) => <li key={name}>{name} → {value}</li>)}
              </ul>
            </section>
          )}
          {currentReview?.files.map(({ path, diff }) => (
            <section key={path} className="flex flex-col gap-2">
              <h3 className="font-mono text-xs">{path}</h3>
              <pre className="max-h-48 min-w-0 overflow-x-hidden overflow-y-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap wrap-anywhere">
                {diff.split('\n').map((line, index) => (
                  <span key={index} className={line.startsWith('+ ') ? 'review-diff-added' : line.startsWith('- ') ? 'text-destructive' : undefined}>
                    {index > 0 ? '\n' : ''}{line}
                  </span>
                ))}
              </pre>
            </section>
          ))}
          <div className="flex justify-end gap-2">
            {currentReview?.id &&
              <Button size="sm" disabled={busy} onClick={() => void apply()}>Approve and apply</Button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
