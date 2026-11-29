import { CopyIcon, EllipsisIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { sourceDraftStore } from '@/canon/source-draft'
import { isDraft, type Specimen } from '@/specimens'

export function DraftMenu({ specimen, copyCode }: { specimen: Specimen; copyCode?: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const canDiscard = isDraft(specimen) && (import.meta.env.DEV || Boolean(specimen.sourceDraft))
  if (!canDiscard && !copyCode) return null

  async function discard() {
    setBusy(true)
    setError('')
    try {
      if (specimen.sourceDraft) {
        sourceDraftStore.remove(specimen.sourceDraft.id)
      } else {
        const response = await fetch('/__lab/toss', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ slug: specimen.slug, reason: 'Discarded by the owner.' }),
        })
        if (!response.ok) throw new Error(((await response.json()) as { error: string }).error)
      }
      location.hash = '#/'
      setOpen(false)
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button aria-label={canDiscard ? 'Draft menu' : 'Workbench menu'} variant="ghost" size="icon-sm">
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {copyCode && <DropdownMenuItem onSelect={copyCode}><CopyIcon />Copy code</DropdownMenuItem>}
          {copyCode && canDiscard && <DropdownMenuSeparator />}
          {canDiscard && <DropdownMenuItem variant="destructive" onSelect={() => {
            setError('')
            setOpen(true)
          }}>
            <Trash2Icon />
            Discard draft
          </DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next) }}>
        <DialogContent>
          <div className="flex flex-col gap-4 p-4">
            <DialogTitle>Discard draft?</DialogTitle>
            <DialogDescription>Remove {specimen.name} from the lab.</DialogDescription>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <DialogClose asChild><Button size="sm" variant="outline" disabled={busy}>Cancel</Button></DialogClose>
              <Button size="sm" variant="destructive" disabled={busy} onClick={() => void discard()}>Discard draft</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
