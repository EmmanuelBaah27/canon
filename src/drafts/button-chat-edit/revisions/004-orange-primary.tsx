import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { CSSProperties } from 'react'

export default function Preview({ className, style }: { className?: string; style?: CSSProperties }) {
  return <Button variant="ghost" data-chat-button className={cn("bg-orange-800 text-white hover:bg-orange-800/90 hover:text-white dark:bg-orange-300 dark:text-neutral-1000 dark:hover:bg-orange-300/90 dark:hover:text-neutral-1000", className)} style={style}>Save workspace</Button>
}
