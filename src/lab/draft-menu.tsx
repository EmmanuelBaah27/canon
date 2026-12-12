import { CodeXmlIcon, PlayIcon, EllipsisIcon, Trash2Icon } from '@/components/ui/icons'
import { IconButton } from '@/components/ui/icon-button'
import { InlineMessage } from '@/components/ui/inline-message'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { sourceDraftStore } from '@/canon/source-draft'
import { isDraft, type Specimen } from '@/specimens'

export function DraftMenu({ specimen, copyCode, filmTheme }: {
  specimen: Specimen
  copyCode?: () => void
  filmTheme?: 'dark' | 'light'
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function requestDiscard() {
    setError('')
    setOpen(true)
  }

  const canDiscard = isDraft(specimen) && (import.meta.env.DEV || Boolean(specimen.sourceDraft))
  const films = filmTheme ? specimen.films : []
  if (!canDiscard && !copyCode && !films.length) return null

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
      {filmTheme ? (
        <>
          {canDiscard && <IconButton label="Discard draft" onClick={requestDiscard}><Trash2Icon aria-hidden="true" /></IconButton>}
          {copyCode && <IconButton label="Copy code" onClick={copyCode}><CodeXmlIcon aria-hidden="true" /></IconButton>}
          {films.map((film) => (
            <IconButton key={film} label={films.length === 1 ? 'Play prototype' : `Play ${film}`} asChild>
              <a href={`/film.html?film=${film}&theme=${filmTheme}&from=${specimen.slug}`}><PlayIcon aria-hidden="true" /></a>
            </IconButton>
          ))}
        </>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton label={canDiscard ? 'Draft menu' : 'Workbench menu'} tooltip={false} tone="foreground">
              <EllipsisIcon aria-hidden="true" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {films.map((film) => (
              <DropdownMenuItem key={film} asChild>
                <a href={`/film.html?film=${film}&theme=${filmTheme}&from=${specimen.slug}`}>
                  <PlayIcon />
                  {films.length === 1 ? 'Film' : `Film: ${film}`}
                </a>
              </DropdownMenuItem>
            ))}
            {copyCode && <DropdownMenuItem onSelect={copyCode}><CodeXmlIcon />Copy code</DropdownMenuItem>}
            {canDiscard && <DropdownMenuItem variant="destructive" onSelect={requestDiscard}>
              <Trash2Icon />
              Discard draft
            </DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard draft?</DialogTitle>
            <DialogDescription>Remove {specimen.name} from the lab.</DialogDescription>
          </DialogHeader>
          {error && <DialogBody><InlineMessage tone="error" size="sm">{error}</InlineMessage></DialogBody>}
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" disabled={busy}>Cancel</Button></DialogClose>
            <Button variant="destructive" disabled={busy} onClick={() => void discard()}>Discard draft</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
