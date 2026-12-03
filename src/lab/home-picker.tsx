import { CheckIcon, ChevronDownIcon } from '@/components/ui/icons'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

const sections = [
  { id: 'components', label: 'Components', href: '#/' },
  { id: 'styles', label: 'Styles', href: '#/styles' },
] as const

export function HomePicker({ value }: { value: typeof sections[number]['id'] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Home section: ${value}`}>
          {sections.find((section) => section.id === value)?.label}
          <ChevronDownIcon data-icon="inline-end" className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {sections.map(({ id, label, href }) => (
          <DropdownMenuItem key={id} asChild>
            <a href={href} aria-current={id === value ? 'page' : undefined}>
              {label}
              {id === value && <CheckIcon aria-hidden className="ml-auto size-4" />}
            </a>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
