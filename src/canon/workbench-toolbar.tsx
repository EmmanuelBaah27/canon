import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { PreviewAxis } from '../../packages/runtime/src/preview-axis'

const labels: Record<string, string> = {
  xs: 'Extra small', sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large',
  'icon-xs': 'Extra small icon', 'icon-sm': 'Small icon', 'icon-lg': 'Large icon', readOnly: 'Read only', 'focus-visible': 'Focus',
}

function label(value: string) {
  return Object.hasOwn(labels, value) ? labels[value] : value.replaceAll('-', ' ').replace(/^./, (first) => first.toUpperCase())
}

export function WorkbenchToolbar({ axes, choices, onChoose }: {
  axes: PreviewAxis[]
  choices: Record<string, string>
  onChoose: (axis: PreviewAxis['id'], option: string) => void
}) {
  const [openAxis, setOpenAxis] = useState<PreviewAxis['id']>()
  if (!axes.length) return null
  return (
    <div role="group" aria-label="Preview configuration" data-preview-configuration
      className="pointer-events-auto flex w-fit max-w-full flex-wrap justify-center gap-2 rounded-lg bg-card p-1 shadow-floating">
      {axes.map((axis) => {
        const value = axis.options.find(({ id }) => id === choices[axis.id])?.id ?? axis.defaultId
        return (
          <DropdownMenu key={axis.id} modal={false} open={openAxis === axis.id}
            onOpenChange={(open) => setOpenAxis((current) => open ? axis.id : current === axis.id ? undefined : current)}>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" className="gap-1" aria-label={`${label(axis.id)} ${label(value)}`}>
                <span className="text-muted-foreground/80">{label(axis.id)}</span>
                <span>{label(value)}</span>
              </Button>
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
