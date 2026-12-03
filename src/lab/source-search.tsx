import { useRef } from 'react'
import { XIcon } from '@/components/ui/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function SourceSearchInput({ label, query, onChange }: {
  label: string
  query: string
  onChange: (query: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="relative w-full max-w-64">
      <Input ref={input} type="search" aria-label={label} placeholder={`${label}…`} className="pr-8 [&::-webkit-search-cancel-button]:hidden" value={query} onChange={(event) => onChange(event.target.value)} />
      {query && (
        <Button type="button" variant="ghost" size="icon-xs" aria-label="Clear search" className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground" onClick={() => { onChange(''); input.current?.focus() }}>
          <XIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

export function SourceSearch({ id, title, label, query, onChange }: {
  id: string
  title: string
  label: string
  query: string
  onChange: (query: string) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="text-base-medium">{title}</h2>
      <SourceSearchInput label={label} query={query} onChange={onChange} />
    </div>
  )
}
