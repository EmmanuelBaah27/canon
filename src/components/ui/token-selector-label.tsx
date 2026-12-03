import { ChevronDownIcon } from '@/components/ui/icons'

export function TokenSwatch({ color }: { color?: string }) {
  return color ? <span aria-hidden="true" className="size-4 shrink-0 rounded-sm border border-border" style={{ backgroundColor: color }} /> : null
}

export function TokenSelectorLabel({ name, color }: { name: string; color?: string }) {
  return <>
    <span className="flex min-w-0 items-center gap-2">
      <TokenSwatch color={color} />
      <span className="truncate">{name}</span>
    </span>
    <ChevronDownIcon data-icon="inline-end" aria-hidden="true" className="text-muted-foreground" />
  </>
}
