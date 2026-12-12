import { SearchIcon } from '@/components/ui/icons'
import { InlineMessage } from '@/components/ui/inline-message'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

export interface ComponentChoice { id: string; name: string; source: { path: string } }

export function ComponentPicker({ components, onSelect, disabled = false }: {
  components: ComponentChoice[]
  onSelect: (component: ComponentChoice) => void | Promise<void>
  disabled?: boolean
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function select(component: ComponentChoice) {
    setPending(true)
    setError('')
    try {
      await onSelect(component)
      setOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the draft.')
    } finally {
      setPending(false)
    }
  }
  const shown = useMemo(() => components.filter((component) => `${component.name} ${component.source.path}`.toLowerCase().includes(query.toLowerCase())), [components, query])
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" disabled={disabled}>New component draft</Button></DialogTrigger>
      <DialogContent>
        <div className="flex flex-col gap-1 px-5 pt-5 pr-12">
          <DialogTitle>Select a component</DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">Create a temporary draft from the connected design system.</DialogDescription>
        </div>
        <div className="relative px-3 pt-4">
          <SearchIcon className="pointer-events-none absolute top-6 left-5 text-muted-foreground" />
          <Input autoFocus aria-label="Search components" placeholder="Search components…" value={query} onChange={(event) => setQuery(event.target.value)} className="pl-8" />
        </div>
        <div role="listbox" aria-label="Components" className="max-h-(--spacing-picker-list-max) overflow-y-auto p-3">
          {shown.map((component) => (
            <button key={component.id} role="option" disabled={pending} className="flex w-full items-center justify-between gap-4 rounded-lg px-2.5 py-2 text-left text-[13px] outline-none hover:bg-muted focus-visible:bg-muted" onClick={() => void select(component)}>
              <span className="font-medium">{component.name}</span>
              <span className="truncate font-mono text-[11px] text-muted-foreground">{component.source.path}</span>
            </button>
          ))}
          {!shown.length && <p className="px-2.5 py-8 text-center text-[13px] text-muted-foreground">No matching components.</p>}
        </div>
        {error && <InlineMessage tone="error" size="sm" className="px-5 pb-4">{error}</InlineMessage>}
        {pending && <InlineMessage size="sm" className="px-5 pb-4">Creating component draft…</InlineMessage>}
      </DialogContent>
    </Dialog>
  )
}
