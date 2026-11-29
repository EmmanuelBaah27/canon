import { ArrowLeftIcon, ClapperboardIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { SourceApproval } from '@/canon/source-approval'
import { cn } from '@/lib/utils'
import { isDraft, type Specimen } from '@/specimens'
import type { AnatomyMode } from './anatomy-overlay'
import { Hint, ThemeToggle } from './chrome'
import { DraftVerdict } from './draft-verdict'

export const anatomyModes: AnatomyMode[] = ['ui', 'skeleton', 'guides']
const modeLabels: Record<AnatomyMode, string> = { ui: 'UI', skeleton: 'Skeleton', guides: 'Guides' }

type RevisionAction = { label: string; run: () => void }
type SourceAction =
  | { kind: 'copy'; run: () => void }
  | { kind: 'review'; review: ComponentProps<typeof SourceApproval> }

export function WorkbenchShell({ specimen, dark, index, count, mode, onMode, history, sourceAction,
  layersOpen, setZoomHost, status, children }: {
  specimen: Specimen
  dark: boolean
  index: number
  count: number
  mode: AnatomyMode
  onMode: (mode: AnatomyMode) => void
  history: { undo?: RevisionAction; redo?: RevisionAction; pending: boolean }
  sourceAction?: SourceAction
  layersOpen: boolean
  setZoomHost: (host: HTMLDivElement | null) => void
  status?: string
  children: ReactNode
}) {
  const canJudge = isDraft(specimen) && (import.meta.env.DEV || Boolean(specimen.sourceDraft))
  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
      <header className="flex min-h-14 flex-wrap items-center gap-2 px-4 py-2">
        <Hint label="Back to the lab" keys="Esc">
          <Button variant="ghost" size="sm" asChild>
            <a href="#/">
              <ArrowLeftIcon data-icon="inline-start" />
              Lab
            </a>
          </Button>
        </Hint>
        <Separator orientation="vertical" className="h-4!" />
        <h1 className="min-w-0 truncate text-sm font-medium">{specimen.name}</h1>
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
          {specimen.films.map((film) => (
            <Button key={film} variant="outline" size="sm" asChild>
              <a href={`/film.html?film=${film}&theme=${dark ? 'dark' : 'light'}&from=${specimen.slug}`}>
                <ClapperboardIcon data-icon="inline-start" />
                Film
              </a>
            </Button>
          ))}
          {history.undo && <Button size="sm" variant="outline" disabled={history.pending} onClick={history.undo.run}>Undo {history.undo.label}</Button>}
          {history.redo && <Button size="sm" variant="outline" disabled={history.pending} onClick={history.redo.run}>Redo {history.redo.label}</Button>}
          {sourceAction?.kind === 'copy' && <Button size="sm" variant="outline" onClick={sourceAction.run}>Copy code</Button>}
          {sourceAction?.kind === 'review' && <SourceApproval key={`source-review:${sourceAction.review.draft.id}`} {...sourceAction.review} />}
          {canJudge && <DraftVerdict key={`verdict:${specimen.sourceDraft?.id ?? specimen.slug}`} specimen={specimen} />}
          <ThemeToggle />
        </div>
      </header>
      <main data-workbench-panels className={cn('relative grid min-h-0 workbench-panel-grid gap-2 px-2',
        layersOpen
          ? 'lg:grid-cols-[var(--spacing-issue-rail)_minmax(0,1fr)_var(--spacing-issue-rail)]'
          : 'lg:grid-cols-[var(--spacing-issue-rail-collapsed)_minmax(0,1fr)_var(--spacing-issue-rail)]')}>
        {children}
      </main>
      <footer className="grid h-11 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 bg-background px-4 font-mono text-xs text-muted-foreground tabular">
        <span className="truncate">{index + 1} of {count}, {specimen.name.toLowerCase()}{specimen.kind === 'breakdown' ? `, ${modeLabels[mode].toLowerCase()}` : ''}</span>
        <div ref={setZoomHost} />
        {status && <span role="status" className="sr-only">{status}</span>}
        <span className="truncate text-right">← → specimens{specimen.kind === 'breakdown' ? ' · G anatomy' : ''} · T theme</span>
      </footer>
    </div>
  )
}
