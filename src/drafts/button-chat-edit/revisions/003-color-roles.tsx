import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { CSSProperties } from 'react'

export default function Preview({ className, style }: { className?: string; style?: CSSProperties }) {
  return <Button variant="ghost" data-chat-button className={cn("bg-neutral-800 text-neutral-50 hover:bg-neutral-800/90 hover:text-neutral-50 dark:bg-neutral-50 dark:text-neutral-1000 dark:hover:bg-neutral-50/90 dark:hover:text-neutral-1000", className)} style={style}>Save workspace</Button>
}
