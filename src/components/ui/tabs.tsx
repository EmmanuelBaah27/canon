import * as React from "react"
import { Tabs as TabsPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col gap-4", className)} {...props} />
}

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn("relative -ml-2 flex max-w-full flex-wrap items-center gap-1 after:pointer-events-none after:absolute after:right-0 after:bottom-0 after:left-2 after:h-px after:bg-border", className)}
      {...props}
    />
  )
}

/**
 * Underline tab. The label sits in a rounded container that fills on hover; the
 * selected tab gets foreground text and a 2 px underline the width of the text.
 * The list sits 8 px left so tab text lines up with the content edge, and the
 * hover container reaches into that space. A 1 px divider runs under the row
 * from the content edge, and the selected underline sits on it.
 */
function TabsTrigger({ className, children, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "group/tab relative z-10 inline-flex h-10 shrink-0 items-center text-sm font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors duration-product ease-out hover:text-foreground disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-foreground",
        "after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent data-[state=active]:after:bg-foreground",
        className
      )}
      {...props}
    >
      <span
        data-slot="tabs-trigger-label"
        className="inline-flex h-7 items-center gap-1 rounded-control-sm px-2 transition-[background-color,box-shadow] duration-product ease-out group-hover/tab:bg-accent group-focus-visible/tab:ring-3 group-focus-visible/tab:ring-focus-ring/50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
      >
        {children}
      </span>
    </TabsPrimitive.Trigger>
  )
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={cn("outline-none", className)} {...props} />
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
