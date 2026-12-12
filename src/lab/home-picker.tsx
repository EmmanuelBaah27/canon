import { SelectMenu, SelectMenuItem } from '@/components/ui/select-menu'

const sections = [
  { id: 'components', label: 'Components', href: '#/' },
  { id: 'styles', label: 'Styles', href: '#/styles' },
] as const

export function HomePicker({ value }: { value: typeof sections[number]['id'] }) {
  return (
    <SelectMenu value={value} label={`Home section: ${value}`}
      display={sections.find((section) => section.id === value)?.label}
      onValueChange={(next) => { window.location.hash = sections.find(({ id }) => id === next)?.href ?? '#/' }}>
      {sections.map(({ id, label }) => <SelectMenuItem key={id} value={id}>{label}</SelectMenuItem>)}
    </SelectMenu>
  )
}
