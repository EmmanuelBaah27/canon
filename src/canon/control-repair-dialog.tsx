import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

export type RepairEvidence = { slot: string; before: string; property: string; conditions: Record<string, string | boolean> }

export function ControlRepairDialog({ evidence, context, onClose, onStage }: {
  evidence: RepairEvidence
  context: { repositoryId: string; path: string; exportName: string; commit: string; draftId: string;
    draftRevision: number; componentId: string; sourceRevision?: string; choices: Record<string, string | boolean> }
  onClose: () => void
  onStage: (revision: string) => void
}) {
  const [after, setAfter] = useState('')
  const [verified, setVerified] = useState<{ after: string; diff: string }>()
  const [message, setMessage] = useState('')
  const [briefCopied, setBriefCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const brief = JSON.stringify({ ...context, ...evidence }, null, 2)
  async function check(stage: boolean) {
    setMessage('')
    setBusy(true)
    try {
      const stored = JSON.parse(sessionStorage.getItem('canon.connected-repository') ?? 'null')
      if (stored?.connection?.id !== context.repositoryId) throw new Error('Reconnect the design system for this draft.')
      const response = await fetch('/__lab/draft/check-control-repair', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...context, ...evidence, after, stage, connection: stored.connection }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Canon could not verify the repair.')
      if (stage) {
        if (typeof result.revision !== 'string') throw new Error('Canon could not stage the repair.')
        onStage(result.revision)
      } else setVerified({ after, diff: result.diff })
    } catch (error) {
      setVerified(undefined)
      setMessage(error instanceof Error ? error.message : 'Canon could not verify the repair.')
    } finally { setBusy(false) }
  }
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent>
        <DialogTitle className="font-medium">Repair with chat</DialogTitle>
        <DialogDescription>{evidence.slot} · {evidence.property} · {evidence.before}</DialogDescription>
        <Button variant="outline" onClick={async () => {
          try {
            await navigator.clipboard.writeText('Find an approved replacement class that restores this Canon control. Return one class value.\n' + brief)
            setBriefCopied(true)
            setMessage('Chat brief copied. Open chat and paste the brief.')
          } catch { setMessage('Canon could not copy the chat brief.') }
        }}>Copy chat brief</Button>
        {briefCopied && <Button asChild variant="outline">
          <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT</a>
        </Button>}
        <label className="grid gap-2 text-sm">
          Proposed replacement class
          <Input value={after} onChange={event => setAfter(event.target.value)} disabled={busy} />
        </label>
        <Button variant="outline" disabled={busy || !after} onClick={() => void check(false)}>Check repair</Button>
        {verified?.after === after && (
          <>
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-sm">{verified.diff}</pre>
            <Button disabled={busy} onClick={() => void check(true)}>Preview repair</Button>
          </>
        )}
        {message && <p role="status" className="text-sm">{message}</p>}
      </DialogContent>
    </Dialog>
  )
}
