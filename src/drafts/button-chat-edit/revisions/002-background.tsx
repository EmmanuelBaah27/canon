import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { CSSProperties } from 'react'

export default function Preview({ className, style }: { className?: string; style?: CSSProperties }) {
  return <Button variant="ghost" data-chat-button className={cn("bg-accent text-foreground", className)} style={style}>Save workspace</Button>
}
