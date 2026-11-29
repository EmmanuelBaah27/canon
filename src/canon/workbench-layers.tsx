import { useState } from 'react'
import { Separator } from '@/components/ui/separator'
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

export function WorkbenchLayers({ layers, selectedId, onSelect, issues }: {
  layers: WorkbenchLayer[]
  selectedId: string
  onSelect: (id: string) => void
  issues: Issue[]
}) {
  const [showIssues, setShowIssues] = useState(() => issues.some((issue) => issue.severity === 'blocker'))
  return (
    <aside aria-label="Workbench" className="z-20 flex max-h-48 min-h-0 flex-col md:max-h-none rounded-(--radius-shell) bg-card shadow-floating">
      <div className="flex gap-2 px-4 py-2">
        <Button size="sm" variant={showIssues ? 'ghost' : 'secondary'} aria-pressed={!showIssues} onClick={() => setShowIssues(false)}>Layers</Button>
        <Button size="sm" variant={showIssues ? 'secondary' : 'ghost'} aria-pressed={showIssues} onClick={() => setShowIssues(true)}>Issues · {issues.length}</Button>
      </div>
      <Separator />
      {showIssues ? <IssuesRail issues={issues} embedded /> : (
        <div role="group" aria-label="Component layers" className="flex flex-col gap-2 overflow-y-auto p-4">
          {layers.map((layer) => {
            const parent = layers.find((entry) => entry.id === layer.parentId)
            return <Button key={layer.id} size="sm" variant={selectedId === layer.id ? 'secondary' : 'ghost'}
              className={parent?.parentId ? 'ml-8 justify-start' : parent ? 'ml-4 justify-start' : 'justify-start'}
              aria-pressed={selectedId === layer.id} onClick={() => onSelect(layer.id)}>{layer.label}</Button>
          })}
        </div>
      )}
    </aside>
  )
}
