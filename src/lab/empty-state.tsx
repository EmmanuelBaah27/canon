import type { ReactNode } from 'react'

export function HomeEmptyState({
  title = 'Connect a design system',
  description = 'Connect and approve a design system to view its components and styles.',
  children,
}: { title?: string; description?: string; children?: ReactNode }) {
  return (
    <section className="grid min-h-120 place-items-center">
      <div className="flex w-full max-w-100 flex-col items-center gap-2 px-6 text-center">
        <h2 className="text-base-medium">{title}</h2>
        <p className="max-w-80 text-balance text-base-regular text-muted-foreground">{description}</p>
        {children && <div className="mt-2">{children}</div>}
      </div>
    </section>
  )
}
