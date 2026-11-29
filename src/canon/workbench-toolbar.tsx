import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { PreviewAxis } from '../../packages/runtime/src/preview-axis'

const labels: Record<string, string> = {
  xs: 'Extra small', sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large',
  'icon-xs': 'Extra small icon', 'icon-sm': 'Small icon', 'icon-lg': 'Large icon', readOnly: 'Read only',
}

function label(value: string) {
  return Object.hasOwn(labels, value) ? labels[value] : value.replaceAll('-', ' ').replace(/^./, (first) => first.toUpperCase())
}

export function WorkbenchToolbar({ axes, choices, onChoose }: {
  axes: PreviewAxis[]
  choices: Record<string, string>
  onChoose: (axis: PreviewAxis['id'], option: string) => void
}) {
  if (!axes.length) return null
  return (
    <div role="group" aria-label="Preview configuration" data-preview-configuration
      className="absolute inset-x-0 top-4 z-20 mx-auto flex w-fit max-w-full flex-wrap justify-center gap-2 rounded-lg bg-card p-2 shadow-floating">
      {axes.map((axis) => {
        const value = axis.options.find(({ id }) => id === choices[axis.id])?.id ?? axis.defaultId
        return (
          <DropdownMenu key={axis.id}>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost">{label(axis.id)}: {label(value)}</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center">
              <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChoose(axis.id, next)}>
                {axis.options.map(({ id }) => <DropdownMenuRadioItem key={id} value={id}>{label(id)}</DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      })}
    </div>
  )
}
