import * as React from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ChevronDownIcon } from '@/components/ui/icons'
import { cn } from '@/lib/utils'

type SelectMenuProps = {
  value: string
  onValueChange: (value: string) => void
  /** What the trigger shows for the current value. */
  display: React.ReactNode
  /** Muted text before the value, such as the axis name in the workbench toolbar. */
  prefix?: React.ReactNode
  /** A node before the value, such as a color swatch. */
  leading?: React.ReactNode
  /** Accessible name for the trigger. Leave it out when the visible text says enough. */
  label?: string
  variant?: 'outline' | 'ghost'
  size?: 'sm' | 'default'
  disabled?: boolean
  /** Stretch the trigger to its container. */
  block?: boolean
  align?: 'start' | 'center' | 'end'
  modal?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
  contentClassName?: string
  children: React.ReactNode
}

/** One choice from a short list. The trigger shows the current value; the menu marks it with a check. */
function SelectMenu({
  value, onValueChange, display, prefix, leading, label, variant = 'outline', size = 'sm', disabled, block,
  align = 'start', modal, open, onOpenChange, className, contentClassName, children,
}: SelectMenuProps) {
  return (
    <DropdownMenu modal={modal} open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant={variant} size={size} disabled={disabled} aria-label={label} data-slot="select-menu-trigger"
          className={cn('gap-1.5 pr-2', block && 'w-full justify-between', className)}>
          <span className="flex min-w-0 items-center gap-1.5">
            {leading}
            {prefix && <span className="text-muted-foreground">{prefix}</span>}
            <span className="truncate">{display}</span>
          </span>
          <ChevronDownIcon data-icon="inline-end" aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} data-slot="select-menu-content" className={cn('w-auto min-w-(--radix-dropdown-menu-trigger-width)', contentClassName)}>
        <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>{children}</DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A choice in a SelectMenu. Description and meta are optional second-line and trailing text. */
function SelectMenuItem({ value, leading, description, meta, disabled, className, children }: {
  value: string
  leading?: React.ReactNode
  description?: React.ReactNode
  meta?: React.ReactNode
  disabled?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <DropdownMenuRadioItem value={value} disabled={disabled} data-slot="select-menu-item"
      className={cn('gap-2', description && 'items-start py-2', className)}>
      {leading}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline gap-2">
          <span className={cn('truncate', description && 'font-medium')}>{children}</span>
          {meta != null && <span className="ml-auto font-mono text-xs text-muted-foreground tabular">{meta}</span>}
        </span>
        {description && <span className="text-pretty text-xs text-muted-foreground">{description}</span>}
      </span>
    </DropdownMenuRadioItem>
  )
}

function SelectMenuSeparator({ className }: { className?: string }) {
  return <DropdownMenuSeparator className={className} />
}

export { SelectMenu, SelectMenuItem, SelectMenuSeparator }
