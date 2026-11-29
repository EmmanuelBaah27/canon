import { HouseIcon, Redo2Icon, Undo2Icon } from '@/components/ui/icons'
import type { ComponentProps, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { workbenchName } from '@/canon/workbench-selection'
import { SourceApproval } from '@/canon/source-approval'
import type { Specimen } from '@/specimens'
import type { AnatomyMode } from './anatomy-overlay'
import { Hint, ThemeToggle } from './chrome'
import { DraftMenu } from './draft-menu'

export const anatomyModes: AnatomyMode[] = ['ui', 'skeleton', 'guides']
const modeLabels: Record<AnatomyMode, string> = { ui: 'UI', skeleton: 'Skeleton', guides: 'Guides' }

type RevisionAction = { label: string; run: () => void }
export function WorkbenchShell({ specimen, dark, index, count, mode, onMode, history, sourceReview, copyCode,
  layersOpen, tuningOpen, setZoomHost, status, children }: {
  specimen: Specimen
  dark: boolean
  index: number
  count: number
  mode: AnatomyMode
  onMode: (mode: AnatomyMode) => void
  history: { undo?: RevisionAction; redo?: RevisionAction; undoTune?: () => void; redoTune?: () => void; pending: boolean }
  sourceReview?: ComponentProps<typeof SourceApproval>
  copyCode?: () => void
  layersOpen: boolean
  tuningOpen: boolean
  setZoomHost: (host: HTMLDivElement | null) => void
  status?: string
  children: ReactNode
}) {
  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-background">
      <header className="flex min-h-14 flex-wrap items-center gap-2 px-4 py-2">
        <Hint label="Back to the lab" keys="Esc">
          <Button variant="ghost" size="icon-sm" asChild>
            <a href="#/" aria-label="Lab">
              <HouseIcon aria-hidden="true" className="text-muted-foreground" />
            </a>
          </Button>
        </Hint>
        <Separator orientation="vertical" className="h-4! self-center!" />
        <h1 className="min-w-0 truncate text-sm font-medium">{workbenchName(specimen.name)}</h1>
        <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
          {specimen.kind === 'breakdown' && (
            <Hint label="Cycle anatomy" keys="G">
              <ToggleGroup type="single" variant="segmented" size="sm" spacing={0} value={mode}
                onValueChange={(value) => value && onMode(value as AnatomyMode)} aria-label="Anatomy view">
                {anatomyModes.map((value) => (
                  <ToggleGroupItem key={value} value={value} className="px-3">{modeLabels[value]}</ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Hint>
          )}
          {history.undo && <Button size="sm" variant="outline" disabled={history.pending} onClick={history.undo.run}>Undo {history.undo.label}</Button>}
          {history.redo && <Button size="sm" variant="outline" disabled={history.pending} onClick={history.redo.run}>Redo {history.redo.label}</Button>}
          {specimen.sourceDraft && (
            <div role="group" aria-label="DialKit edit history" className="flex items-center gap-1">
              <Button size="icon-sm" variant="ghost" aria-label="Undo DialKit edit" title="Undo DialKit edit"
                disabled={history.pending || !history.undoTune} onClick={history.undoTune}>
                <Undo2Icon className="text-muted-foreground" />
              </Button>
              <Button size="icon-sm" variant="ghost" aria-label="Redo DialKit edit" title="Redo DialKit edit"
                disabled={history.pending || !history.redoTune} onClick={history.redoTune}>
                <Redo2Icon className="text-muted-foreground" />
              </Button>
            </div>
          )}
          {sourceReview && <SourceApproval key={`source-review:${sourceReview.draft.id}`} {...sourceReview} />}
          <DraftMenu key={specimen.slug} specimen={specimen} copyCode={copyCode} filmTheme={dark ? 'dark' : 'light'} />
          <ThemeToggle compact />
        </div>
      </header>
      <main data-workbench-panels data-layers-open={layersOpen} data-tuning-open={tuningOpen}
        className="workbench-panel-grid relative isolate grid min-h-0">
        {children}
      </main>
      <footer className="grid h-11 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 bg-background px-4 font-mono text-xs text-muted-foreground tabular">
        <span className="truncate">{index + 1} of {count}{specimen.kind === 'breakdown' ? `, ${modeLabels[mode].toLowerCase()}` : ''}</span>
        <div ref={setZoomHost} />
        {status && <span role="status" className="sr-only">{status}</span>}
        <span className="truncate text-right">← → specimens{specimen.kind === 'breakdown' ? ' · G anatomy' : ''} · T theme</span>
      </footer>
    </div>
  )
}
