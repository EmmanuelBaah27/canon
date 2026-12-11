import { Badge } from '@/components/ui/badge'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { ComponentsIcon } from '@/components/ui/icons'

export const cardGridClass = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'

type CardAction = { href: string; onOpen?: never } | { href?: never; onOpen: () => void }

export function ComponentCard({ name, label, href, onOpen, opening, disabled, preview, menu, unapplied }: CardAction & {
  name: string
  label: string
  opening?: boolean
  disabled?: boolean
  preview: ReactNode
  menu?: ReactNode
  unapplied?: boolean
}) {
  const footer = (
    <>
      <ComponentsIcon aria-hidden="true" className="size-5 shrink-0 self-start text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{opening ? 'Opening…' : name}</span>
      {unapplied && <Badge variant="warning">Unapplied</Badge>}
    </>
  )

  return (
    <article className="relative min-w-0">
      <Button asChild={Boolean(href)} variant="ghost" aria-label={label} aria-busy={opening}
        disabled={disabled} onClick={onOpen}
        className="h-full min-h-12 w-full justify-start gap-3 rounded-xl border-border bg-card px-4 pt-44 pb-4 text-left active:not-aria-[haspopup]:scale-100 active:bg-accent motion-reduce:transition-none">
        {href ? <a href={href}>{footer}</a> : footer}
      </Button>
      <div inert className="pointer-events-none absolute inset-px overflow-hidden rounded-xl">
        <div className="h-40 overflow-hidden bg-muted/50">{preview}</div>
      </div>
      {menu && <div className="absolute right-2 top-2">{menu}</div>}
    </article>
  )
}
