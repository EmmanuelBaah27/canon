import { MoonIcon, SunIcon } from '@/components/ui/icons'
import { IconButton } from '@/components/ui/icon-button'
import type { ReactNode } from 'react'
import { Kbd } from '@/components/ui/kbd'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTheme } from './hooks'

export function Label({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[11px] tracking-[0.04em] text-muted-foreground uppercase">[ {children} ]</span>
}

export function Hint({ label, keys, children }: { label: string; keys: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>
        {label} <Kbd>{keys}</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { dark, toggle } = useTheme()
  return (
    <IconButton label={dark ? 'Switch to light theme' : 'Switch to dark theme'} shortcut="T"
      variant={compact ? 'ghost' : 'outline'} tone={compact ? 'muted' : 'foreground'} onClick={toggle}>
      {dark ? <SunIcon aria-hidden="true" /> : <MoonIcon aria-hidden="true" />}
    </IconButton>
  )
}
