import type { ReactNode } from 'react'

export const underlinedOptions = 'max-w-full flex-wrap gap-2 rounded-none'
export const underlinedOption = 'group/category h-10 rounded-none border-transparent bg-transparent px-2 text-sm text-muted-foreground shadow-none first:pl-0 hover:bg-transparent hover:text-foreground data-[state=on]:bg-transparent data-[state=on]:font-semibold data-[state=on]:text-foreground data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-foreground'

export function UnderlinedOptionLabel({ children }: { children: ReactNode }) {
  return <span className="relative flex h-full items-center after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-transparent group-data-[state=on]/category:after:bg-foreground group-data-[state=active]/category:after:bg-foreground">{children}</span>
}
