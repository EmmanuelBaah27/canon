import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { AlertCircleIcon, SmallCheckIcon } from "@/components/ui/icons"

const inlineMessageVariants = cva("text-pretty", {
  variants: {
    tone: {
      default: "text-foreground",
      muted: "text-muted-foreground",
      error: "text-destructive-text",
      success: "text-success",
    },
    size: {
      default: "text-sm",
      sm: "text-xs",
    },
  },
  defaultVariants: {
    tone: "muted",
    size: "default",
  },
})

const toneIcons = {
  default: AlertCircleIcon,
  muted: AlertCircleIcon,
  error: AlertCircleIcon,
  success: SmallCheckIcon,
}

/**
 * One line of status or error text. Errors announce as alerts; every other tone
 * announces politely as status. Use the default size on a page and `sm` inside
 * dialogs, cards and previews. `icon` adds the tone's icon before the text.
 */
function InlineMessage({
  className,
  tone = "muted",
  size = "default",
  icon = false,
  role,
  children,
  ...props
}: React.ComponentProps<"p"> & VariantProps<typeof inlineMessageVariants> & { icon?: boolean }) {
  const Icon = toneIcons[tone ?? "muted"]
  return (
    <p
      data-slot="inline-message"
      data-tone={tone}
      role={role ?? (tone === "error" ? "alert" : "status")}
      className={cn(inlineMessageVariants({ tone, size }), icon && "flex items-start gap-1.5", className)}
      {...props}
    >
      {icon && (
        <Icon
          aria-hidden="true"
          className={cn("shrink-0", size === "sm" ? "mt-px size-3.5" : "mt-0.5 size-4")}
        />
      )}
      {icon ? <span className="min-w-0">{children}</span> : children}
    </p>
  )
}

export { InlineMessage }
