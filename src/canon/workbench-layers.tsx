import { useId, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import type { Issue } from '@canon/core'
import { IssuesRail } from './issues-rail'
import type { BorderEvidence } from './visual-editors'

export type WorkbenchLayer = {
  id: string
  label: string
  parentId?: string
  source: { path: string; exportName: string }
  editor?: BorderEvidence
}

export function WorkbenchLayers({ layers, selectableLayers, selectedId, onSelect, issues, open, onOpenChange, dark }: {
  layers: WorkbenchLayer[]
  selectableLayers: WorkbenchLayer[]
  selectedId?: string
  onSelect: (id: string) => void
  issues: Issue[]
  open: boolean
  dark: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [showIssues, setShowIssues] = useState(false)
  const panelId = useId()
  const reduceMotion = useReducedMotion()
  return (
    <aside aria-label="Workbench" data-open={open}
      className="workbench-layer-panel absolute bottom-4 left-4 z-60 flex max-h-48 min-h-0 min-w-0 flex-col lg:relative lg:bottom-auto lg:left-auto lg:max-h-none">
      <div className="dialkit-root workbench-layer-surface" data-theme={dark ? 'dark' : 'light'}>
        <div className={cn('workbench-layer-header flex', open ? 'items-center' : 'justify-center')}>
          {open && <>
            <Button size="sm" variant={showIssues ? 'ghost' : 'secondary'} aria-pressed={!showIssues} onClick={() => setShowIssues(false)}>Layers</Button>
            <Button size="sm" variant={showIssues ? 'secondary' : 'ghost'} aria-pressed={showIssues} onClick={() => setShowIssues(true)}>Issues · {issues.length}</Button>
          </>}
          <Button size="icon-sm" variant="ghost" className={open ? 'order-first sm:order-none sm:ml-auto' : undefined} aria-expanded={open}
            aria-controls={panelId} aria-label={open ? 'Hide layers' : 'Show layers'} onClick={() => onOpenChange(!open)}>
            {open ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
          </Button>
        </div>
        <motion.div id={panelId} initial={false} inert={!open} aria-hidden={!open}
          animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }}
          transition={reduceMotion ? { duration: 0 } : { type: 'spring', visualDuration: 0.35, bounce: 0.15 }}
          className="flex min-h-0 flex-col overflow-hidden">
          <Separator className="workbench-layer-divider" />
          {showIssues ? <IssuesRail issues={issues} embedded /> : (
            <div role="group" aria-label="Component layers" className="workbench-layer-list flex flex-col overflow-y-auto overscroll-contain">
              {layers.map((layer) => {
                const parent = layers.find((entry) => entry.id === layer.parentId)
                const indent = parent?.parentId ? 'ml-8' : parent ? 'ml-4' : undefined
                if (!selectableLayers.some(({ id }) => id === layer.id)) {
                  return <span key={layer.id} className={cn('workbench-layer-row flex items-center px-3 text-sm text-muted-foreground', indent)}>{layer.label}</span>
                }
                return <Button key={layer.id} size="sm" variant={selectedId === layer.id ? 'secondary' : 'ghost'}
                  className={cn('workbench-layer-row justify-start', indent)}
                  aria-pressed={selectedId === layer.id} onClick={() => onSelect(layer.id)}>{layer.label}</Button>
              })}
            </div>
          )}
        </motion.div>
      </div>
    </aside>
  )
}
