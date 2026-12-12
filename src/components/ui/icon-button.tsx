import * as React from "react"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

type IconButtonProps = Omit<React.ComponentProps<typeof Button>, "size" | "aria-label"> & {
  /** Names the button for screen readers and in its tooltip. */
  label: string
  /** Optional keyboard shortcut shown in the tooltip, such as "T". */
  shortcut?: string
  /** Set false when a visible label or menu already explains the button. */
  tooltip?: boolean
  /** 32 px by default (the workbench size); xs is 24 px for dense rows. */
  size?: "default" | "sm" | "xs" | "lg"
  /** Muted icons by default; foreground for emphasis. */
  tone?: "muted" | "foreground"
}

const sizes = { default: "icon", sm: "icon-sm", xs: "icon-xs", lg: "icon-lg" } as const

/**
 * Square button that holds one icon. It always has an accessible name, and its
 * tooltip repeats that name with an optional shortcut.
 */
function IconButton({
  label,
  shortcut,
  tooltip = true,
  size = "default",
  tone = "muted",
  variant = "ghost",
  className,
  ...props
}: IconButtonProps) {
  const button = (
    <Button
      data-slot="icon-button"
      variant={variant}
      size={sizes[size]}
      aria-label={label}
      className={cn(tone === "muted" && "[&_svg]:text-muted-foreground", className)}
      {...props}
    />
  )
  if (!tooltip) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  )
}

export { IconButton }
