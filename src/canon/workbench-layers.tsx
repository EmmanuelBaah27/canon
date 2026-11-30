import { Button } from '@/components/ui/button'
import type { PreviewAxis } from '../../packages/runtime/src/preview-axis'
import type { Issue } from '@canon/core'
import { workbenchName } from './workbench-selection'
import { IssuesRail } from './issues-rail'
import type { VisualControl } from './visual-source'
import type { BorderEvidence } from './visual-editors'

export type WorkbenchLayer = {
  id: string
  label: string
  parentId?: string
  sourceSlot?: string
  source?: { path: string; exportName: string }
  editor?: BorderEvidence
  iconInheritsText?: boolean
  visualControls?: VisualControl[]
  axes?: PreviewAxis[]
}

export function WorkbenchLayers({ layers, selectableLayers, selectedId, onSelect, issues, showIssues }: {
  layers: WorkbenchLayer[]
  selectableLayers: WorkbenchLayer[]
  selectedId?: string
  issues: Issue[]
  showIssues: boolean
  onSelect: (id: string) => void
}) {
  const editable = new Set(selectableLayers.map(({ id }) => id))
  return (
    <>
      {showIssues ? <div className="min-h-0 overflow-y-auto px-4 pt-2 pb-4"><IssuesRail issues={issues} embedded /></div> : (
        <div role="group" aria-label="Component layers" className="workbench-layer-list flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-1">
          {layers.filter(({ id }) => editable.has(id)).map((layer) => (
            <Button key={layer.id} size="sm" variant="ghost" className="workbench-layer-row workbench-layer-action justify-start px-2"
              aria-pressed={selectedId === layer.id} onClick={() => onSelect(layer.id)}>{workbenchName(layer.label)}</Button>
          ))}
          {layers.filter(({ id }) => !editable.has(id)).map((layer) => (
            <span key={layer.id} className="workbench-layer-row flex items-center px-2 text-xs text-muted-foreground">{workbenchName(layer.label)}</span>
          ))}
        </div>
      )}
    </>
  )
}
