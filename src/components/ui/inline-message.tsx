import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const inlineMessageVariants = cva("text-pretty", {
  variants: {
    tone: {
      default: "text-foreground",
      muted: "text-muted-foreground",
      error: "text-destructive",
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

/**
 * One line of status or error text. Errors announce as alerts; every other tone
 * announces politely as status. Use the default size on a page and `sm` inside
 * dialogs, cards and previews.
 */
function InlineMessage({
  className,
  tone = "muted",
  size = "default",
  role,
  ...props
}: React.ComponentProps<"p"> & VariantProps<typeof inlineMessageVariants>) {
  return (
    <p
      data-slot="inline-message"
      data-tone={tone}
      role={role ?? (tone === "error" ? "alert" : "status")}
      className={cn(inlineMessageVariants({ tone, size }), className)}
      {...props}
    />
  )
}

export { InlineMessage }
