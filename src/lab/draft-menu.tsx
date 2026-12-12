import { CodeXmlIcon, PlayIcon, EllipsisIcon, Trash2Icon } from '@/components/ui/icons'
import { InlineMessage } from '@/components/ui/inline-message'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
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
          {canDiscard && <Button aria-label="Discard draft" title="Discard draft" variant="ghost" size="icon"
            onClick={requestDiscard}><Trash2Icon className="text-muted-foreground" /></Button>}
          {copyCode && <Button aria-label="Copy code" title="Copy code" variant="ghost" size="icon" onClick={copyCode}><CodeXmlIcon className="text-muted-foreground" /></Button>}
          {films.map((film) => (
            <Button key={film} variant="ghost" size="icon" asChild>
              <a aria-label={films.length === 1 ? 'Play prototype' : `Play ${film}`} title="Play prototype"
                href={`/film.html?film=${film}&theme=${filmTheme}&from=${specimen.slug}`}><PlayIcon className="text-muted-foreground" /></a>
            </Button>
          ))}
        </>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button aria-label={canDiscard ? 'Draft menu' : 'Workbench menu'} variant="ghost" size="icon">
              <EllipsisIcon />
            </Button>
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
          <div className="flex flex-col gap-4 p-4">
            <DialogTitle>Discard draft?</DialogTitle>
            <DialogDescription>Remove {specimen.name} from the lab.</DialogDescription>
            {error && <InlineMessage tone="error" size="sm">{error}</InlineMessage>}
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
