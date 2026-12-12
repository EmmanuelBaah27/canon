import { useEffect, useState } from 'react'
import type { RepositoryConnection } from '@canon/core'
import { approvePromotionCandidate, listPromotionCandidates, mergePromotionCandidate } from '@/canon/repository-actions'
import { workbenchName } from '@/canon/workbench-selection'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { InlineMessage } from '@/components/ui/inline-message'

type Candidates = Awaited<ReturnType<typeof listPromotionCandidates>>['candidates']

function PromotionApproval({ connection, candidate, onDiscard, onMerged }: { connection: RepositoryConnection; candidate: Candidates[number]; onDiscard: () => void; onMerged: () => void }) {
  const [branch, setBranch] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const { id, proposal } = candidate
  const canApprove = Boolean(proposal) && connection.kind === 'local'

  async function approve() {
    if (!canApprove || !proposal || pending || branch) return
    setPending(true)
    setError('')
    try {
      const result = await approvePromotionCandidate(connection, id, proposal)
      setBranch(result.branch)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the promotion branch.')
    } finally {
      setPending(false)
    }
  }

  async function merge() {
    if (pending || !branch) return
    setPending(true)
    setError('')
    try {
      await mergePromotionCandidate(connection, id)
      onMerged()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not merge the promotion branch.')
    } finally {
      setPending(false)
    }
  }

  return (
    <footer className="flex flex-col gap-4 text-sm">
      {error && <InlineMessage tone="error" size="sm">{error}</InlineMessage>}
      {branch ? (
        <>
          <InlineMessage tone="success" size="sm">Created branch <code className="break-all">{branch}</code>.</InlineMessage>
          <Button className="self-end" disabled={pending} onClick={() => void merge()}>{pending ? 'Merging…' : `Merge into ${connection.defaultBranch}`}</Button>
        </>
      ) : (
        <>
          <p className="text-muted-foreground">{canApprove ? 'Approval creates a branch for the addition.' : connection.kind !== 'local' ? 'Connect a local checkout to approve this addition.' : 'Canon could not prepare this component as a standalone addition.'}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={pending} onClick={onDiscard}>Discard</Button>
            {canApprove && <Button disabled={pending} onClick={() => void approve()}>{pending ? 'Creating branch…' : 'Approve addition'}</Button>}
          </div>
        </>
      )}
    </footer>
  )
}

export function PromotionCandidates({ connection, revision, onMerged }: { connection: RepositoryConnection; revision: number; onMerged: () => void }) {
  const [candidates, setCandidates] = useState<Candidates>([])
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    setCandidates([])
    setError('')
    void listPromotionCandidates(connection, controller.signal).then(({ candidates }) => {
      if (!controller.signal.aborted) setCandidates(candidates)
    }, () => {
      if (!controller.signal.aborted) setError('Could not check for component reuse.')
    })
    return () => controller.abort()
  }, [connection, revision])

  if (error) return <InlineMessage>{error}</InlineMessage>
  if (!candidates.length) return null
  return (
    <details className="mt-2 self-start rounded-shape-surface bg-muted px-4 py-2 text-sm">
      <summary className="cursor-pointer font-medium">Promotion candidates ({candidates.length})</summary>
      <ul className="mt-2 flex flex-col items-start gap-2">
        {candidates.map((candidate) => {
          const { id, name, uses } = candidate
          const displayName = workbenchName(name)
          return <li key={id}>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="ghost" className="px-2">{displayName} <span className="text-muted-foreground">({uses.length} uses)</span></Button>
              </DialogTrigger>
              <DialogContent className="max-h-dvh gap-6 overflow-y-auto p-6">
                <div className="flex flex-col gap-2 pr-8">
                  <DialogTitle>Add {displayName} to the design system?</DialogTitle>
                  <DialogDescription>Design system: {connection.name}</DialogDescription>
                </div>
                <details className="text-muted-foreground">
                  <summary className="cursor-pointer">
                    <span className="ml-1 font-medium text-foreground">{uses.length} uses</span>
                    <span className="ml-2">View source locations</span>
                  </summary>
                  <ul className="flex flex-col gap-2 py-2">
                    {uses.map(({ path, line, column }) => (
                      <li key={`${path}:${line}:${column}`} className="break-all"><code>{path}:{line}:{column}</code></li>
                    ))}
                  </ul>
                </details>
                {candidate.proposal && (
                  <details className="text-muted-foreground">
                    <summary className="cursor-pointer">
                      <span className="ml-1">Adds <code className="break-all font-medium text-foreground">{candidate.proposal.path}</code></span>
                      <span className="ml-2">View proposed file</span>
                    </summary>
                    <pre className="mt-2 max-h-64 overflow-auto rounded-shape-field bg-muted p-3 text-xs text-foreground">{candidate.proposal.code}</pre>
                    {candidate.proposal.entry && <>
                      <p className="mt-3">Exports it from <code className="break-all font-medium text-foreground">{candidate.proposal.entry.path}</code></p>
                      <pre className="mt-2 overflow-auto rounded-shape-field bg-muted p-3 text-xs text-foreground">{candidate.proposal.entry.code.trimEnd().split('\n').at(-1)}</pre>
                    </>}
                  </details>
                )}
                <PromotionApproval connection={connection} candidate={candidate} onMerged={onMerged} onDiscard={() => setCandidates((entries) => entries.filter((entry) => entry.id !== id))} />
              </DialogContent>
            </Dialog>
          </li>
        })}
      </ul>
    </details>
  )
}
