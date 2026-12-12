import { SelectMenu, SelectMenuItem, SelectMenuSeparator } from '@/components/ui/select-menu'
import { kindOrder, kinds, type Kind } from '@/specimens/kinds'

export type KindFilter = Kind | 'all'

export function KindMenu({ value, counts, onChange }: { value: KindFilter; counts: Record<Kind, number>; onChange: (value: KindFilter) => void }) {
  const total = kindOrder.reduce((sum, kind) => sum + counts[kind], 0)
  return (
    <SelectMenu value={value} onValueChange={(next) => onChange(next as KindFilter)}
      display={value === 'all' ? 'All work' : kinds[value].label} contentClassName="w-[340px]">
      <SelectMenuItem value="all" meta={total}>All work</SelectMenuItem>
      <SelectMenuSeparator />
      {kindOrder.map((kind) => (
        <SelectMenuItem key={kind} value={kind} meta={counts[kind]} description={<>
          {kinds[kind].does}
          {kinds[kind].make && <code className="mt-1 block w-fit rounded-shape-control bg-muted px-1.5 font-mono shadow-hairline text-muted-foreground">{kinds[kind].make}</code>}
        </>}>{kinds[kind].label}</SelectMenuItem>
      ))}
    </SelectMenu>
  )
}
