import type { ReactNode } from 'react'
import { ArrowRightIcon } from '@/components/ui/icons'
import { cn } from '@/lib/utils'

export const cardGridClass = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,272px),1fr))] gap-4'
export const cardActionClass = 'card-action absolute inset-0 z-10 rounded-gallery-outline outline-none focus-visible:ring-3 focus-visible:ring-focus-ring/50'

const EASE = 'ease-[cubic-bezier(0.23,1,0.32,1)]'

export function ComponentCard({ name, detail, action, preview, menu }: {
  name: string
  detail: string
  action: ReactNode
  preview: ReactNode
  menu?: ReactNode
}) {
  return (
    <article className="group/tile relative">
      {action}
      <div
        className={cn(
          'relative flex flex-col rounded-gallery-outline bg-card p-2 shadow-[var(--rim),var(--elevation-raised)] transition-[scale] duration-150 ease-out group-has-[.card-action:active]/tile:scale-[0.99] motion-reduce:transition-none',
          '[--rim:inset_0_0_0_1px_var(--border),inset_0_1px_0_oklch(1_0_0/0.8)] dark:[--rim:inset_0_0_0_1px_oklch(1_0_0/0.09),inset_0_1px_0_oklch(1_0_0/0.12)]',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-0 z-[1] rounded-gallery-outline opacity-0 shadow-floating transition-opacity duration-200 group-hover/tile:opacity-100 group-has-[.card-action:focus-visible]/tile:opacity-100 motion-reduce:transition-none',
            '[box-shadow:var(--elevation-floating),inset_0_0_0_1px_oklch(0.2_0_0/0.18)] dark:[box-shadow:var(--elevation-floating),inset_0_0_0_1px_oklch(1_0_0/0.22),inset_0_1px_0_oklch(1_0_0/0.18)]',
            EASE,
          )}
        />
        <div className="relative overflow-hidden rounded-xl shadow-inset">
          {preview}
        </div>
        <div className="flex min-h-12 items-center justify-between gap-2 px-2 pt-2">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{name}</span>
            <span className="truncate text-xs text-muted-foreground">{detail}</span>
          </div>
          {menu ? (
            <span className="relative z-20">
              {menu}
            </span>
          ) : (
            <span className="grid h-8 shrink-0 place-items-center">
              <span
                aria-hidden
                className={cn(
                  'col-start-1 row-start-1 flex items-center gap-1 justify-self-end text-sm font-medium opacity-0 transition-opacity duration-200 group-hover/tile:opacity-100 group-hover/tile:delay-75 group-has-[.card-action:focus-visible]/tile:opacity-100 motion-reduce:transition-none',
                  EASE,
                )}
              >
                Open
                <ArrowRightIcon />
              </span>
            </span>
          )}
        </div>
      </div>
    </article>
  )
}
