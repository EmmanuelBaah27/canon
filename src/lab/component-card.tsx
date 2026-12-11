import type { ReactNode } from 'react'
import { LabGridIcon } from '@/components/ui/icons'

export const cardGridClass = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'
export const cardActionClass = 'absolute inset-0 z-10 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-focus-ring/50'

export function ComponentCard({ name, detail, action, preview, menu }: {
  name: string
  detail: string
  action: ReactNode
  preview: ReactNode
  menu?: ReactNode
}) {
  return (
    <article className="relative min-w-0 rounded-xl border border-border bg-card">
      {action}
      <div className="pointer-events-none m-px grid h-40 place-items-center overflow-hidden rounded-xl bg-muted/50">
        <div className="h-full w-full">{preview}</div>
      </div>
      <div className="flex min-h-12 items-start gap-3 p-4">
        <LabGridIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="block truncate font-mono text-xs text-muted-foreground">{detail}</span>
        </div>
        {menu && <div className="relative z-20">{menu}</div>}
      </div>
    </article>
  )
}
