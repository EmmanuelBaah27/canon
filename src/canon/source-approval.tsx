import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { SourceDraft } from './source-draft'

type Review = { id: string; files: { path: string; diff: string }[] }

async function request<T>(action: string, payload: object): Promise<T> {
  const response = await fetch('/__lab/draft/' + action, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Could not finish source approval.')
  return result as T
}

export function SourceApproval({ draft, part, choices, values, sourceRevision, dark, medium }: {
  draft: SourceDraft; part: string; choices: Record<string, string>; values: Record<string, unknown>; sourceRevision?: string; dark: boolean; medium: boolean
}) {
  const [open, setOpen] = useState(false)
  const [review, setReview] = useState<{ result: Review; fingerprint: string }>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const identity = { draftId: draft.id, draftRevision: draft.revision }
  const fingerprint = JSON.stringify([identity, part, choices, sourceRevision, values, dark, medium])
  const currentReview = review?.fingerprint === fingerprint ? review.result : undefined

  async function prepare() {
    setBusy(true)
    setReview(undefined)
    setMessage('')
    setError('')
    try {
      const stored = JSON.parse(sessionStorage.getItem('canon.connected-repository') ?? 'null')
      if (stored?.connection?.id !== draft.repositoryId) throw new Error('Reconnect the design system for this draft before reviewing changes.')
      const result = await request<Review>('review-source', {
        ...identity, componentId: draft.manifest.id, commit: draft.designSystemCommit,
        connection: stored.connection, part, choices, values, sourceRevision, dark, medium,
      })
      setReview({ result, fingerprint })
    } catch (cause) { setError((cause as Error).message) }
    finally { setBusy(false) }
  }

  async function apply() {
    if (!currentReview) return
    setBusy(true)
    setError('')
    try {
      await request<{ files: string[] }>('apply-source', {
        ...identity, proposalId: currentReview.id, confirmation: 'Approve and apply',
      })
      setReview(undefined)
      setMessage('Applied to the shared source in your local checkout.')
    } catch (cause) { setError((cause as Error).message) }
    finally { setBusy(false) }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next)
      if (next) void prepare()
    }}>
      <DialogTrigger asChild><Button size="sm" variant="outline">Review source edits</Button></DialogTrigger>
      <DialogContent>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
          <DialogTitle>Review shared source edits</DialogTitle>
          <DialogDescription>Approve the patch for this layer and preview configuration to update the connected checkout.</DialogDescription>
          {busy && <p role="status" className="text-sm text-muted-foreground">Working on the source patch…</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {message && <p role="status" className="text-sm text-foreground">{message}</p>}
          {currentReview?.files.map(({ path, diff }) => (
            <section key={path} className="flex flex-col gap-2">
              <h3 className="font-mono text-xs">{path}</h3>
              <pre className="max-h-48 overflow-auto rounded-md bg-muted p-2 text-xs">{diff}</pre>
            </section>
          ))}
          <div className="flex justify-end gap-2">
            {review && !currentReview &&
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void prepare()}>Review current edits</Button>}
            {currentReview &&
              <Button size="sm" disabled={busy} onClick={() => void apply()}>Approve and apply</Button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
