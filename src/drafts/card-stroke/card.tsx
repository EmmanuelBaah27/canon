import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <article data-card-stroke className={cn("grid w-80 gap-2 rounded-[calc(var(--spacing)*6)] bg-card p-6 text-card-foreground shadow-floating border border-border", className)} style={style}>
      <h2 className="text-sm font-medium">North Studio</h2>
      <p className="text-xs text-muted-foreground">Workspace settings</p>
    </article>
  )
}
