import { useId, useState } from 'react'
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

export function WorkbenchLayers({ layers, selectableLayers, selectedId, onSelect, issues, open, onOpenChange }: {
  layers: WorkbenchLayer[]
  selectableLayers: WorkbenchLayer[]
  selectedId?: string
  onSelect: (id: string) => void
  issues: Issue[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [showIssues, setShowIssues] = useState(false)
  const panelId = useId()
  return (
    <aside aria-label="Workbench"
      className="workbench-layer-panel absolute bottom-4 left-4 z-60 flex max-h-48 min-h-0 min-w-0 flex-col rounded-(--radius-shell) bg-card shadow-floating lg:relative lg:bottom-auto lg:left-auto lg:max-h-none">
      <div className={cn('flex gap-2', open ? 'items-center px-2 py-2 sm:px-4' : 'justify-center p-1')}>
        {open && <>
          <Button size="sm" variant={showIssues ? 'ghost' : 'secondary'} aria-pressed={!showIssues} onClick={() => setShowIssues(false)}>Layers</Button>
          <Button size="sm" variant={showIssues ? 'secondary' : 'ghost'} aria-pressed={showIssues} onClick={() => setShowIssues(true)}>Issues · {issues.length}</Button>
        </>}
        <Button size="icon-sm" variant="ghost" className={open ? 'order-first sm:order-none sm:ml-auto' : undefined} aria-expanded={open}
          aria-controls={panelId} aria-label={open ? 'Hide layers' : 'Show layers'} onClick={() => onOpenChange(!open)}>
          {open ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
        </Button>
      </div>
      <div id={panelId} hidden={!open} className={cn('min-h-0 flex-col overflow-hidden', open && 'flex')}>
        <Separator />
        {showIssues ? <IssuesRail issues={issues} embedded /> : (
          <div role="group" aria-label="Component layers" className="flex flex-col gap-2 overflow-y-auto overscroll-contain p-4">
            {layers.map((layer) => {
              const parent = layers.find((entry) => entry.id === layer.parentId)
              const indent = parent?.parentId ? 'ml-8' : parent ? 'ml-4' : undefined
              if (!selectableLayers.some(({ id }) => id === layer.id)) {
                return <span key={layer.id} className={cn('flex h-(--spacing-control-sm) items-center px-3 text-sm text-muted-foreground', indent)}>{layer.label}</span>
              }
              return <Button key={layer.id} size="sm" variant={selectedId === layer.id ? 'secondary' : 'ghost'}
                className={cn('justify-start', indent)}
                aria-pressed={selectedId === layer.id} onClick={() => onSelect(layer.id)}>{layer.label}</Button>
            })}
          </div>
        )}
      </div>
    </aside>
  )
}
