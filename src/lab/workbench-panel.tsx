import { useId, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { LayersIcon, PanelLeftCloseIcon, PanelRightCloseIcon, SlidersHorizontalIcon } from '@/components/ui/icons'
import { Button } from '@/components/ui/button'

export function WorkbenchPanel({ label, side, open, docked, dark, onOpenChange, heading, children }: {
  label: string
  side: 'left' | 'right'
  open: boolean
  docked: boolean
  dark: boolean
  onOpenChange: (open: boolean) => void
  heading?: ReactNode
  children: ReactNode
}) {
  const id = useId()
  const reduceMotion = useReducedMotion()
  const Icon = open
    ? side === 'left' ? PanelLeftCloseIcon : PanelRightCloseIcon
    : side === 'left' ? LayersIcon : SlidersHorizontalIcon
  return (
    <aside aria-label={side === 'left' ? 'Workbench' : 'Tuning'} data-side={side} data-open={open}
      className="workbench-panel dialkit-root" data-theme={dark ? 'dark' : 'light'}>
      <motion.div id={id} inert={!open} aria-hidden={!open} className="workbench-panel-surface"
        initial={false}
        animate={{ opacity: open ? 1 : 0, scale: open || docked || reduceMotion ? 1 : 0.96 }}
        transition={docked || reduceMotion ? { duration: 0 } : { type: 'spring', visualDuration: 0.15, bounce: 0.3 }}>
        {heading && <div className="workbench-panel-heading flex min-w-0 items-center px-4">{heading}</div>}
        {children}
      </motion.div>
      <Button size="icon" variant="ghost" className="workbench-panel-toggle border-0 shadow-none aria-expanded:bg-transparent aria-expanded:hover:bg-muted dark:aria-expanded:hover:bg-muted/50"
        aria-expanded={open} aria-controls={id} aria-label={`${open ? 'Hide' : 'Show'} ${label}`}
        onClick={() => onOpenChange(!open)}>
        <Icon aria-hidden="true" className="text-muted-foreground" />
      </Button>
    </aside>
  )
}
