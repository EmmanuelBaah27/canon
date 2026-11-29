import { ArrowLeftIcon, ClapperboardIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { DialRoot } from 'dialkit'
import 'dialkit/styles.css'
import { Button } from '@/components/ui/button'
import { ConnectedPreview } from '@/canon/connected-preview'
import type { BorderEvidence } from '@/canon/visual-editors'
import type { FramePreview } from '@/canon/external-preview-frame'
import importRevisions from '@/canon/import-revisions.json'
import { importHistory } from '@/canon/import-revision-history'
import { cn } from '@/lib/utils'
import { Separator } from '@/components/ui/separator'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useEverything, type Specimen } from '@/specimens'
import { WorkbenchLayers, type WorkbenchLayer } from '@/canon/workbench-layers'
import { SourceDialkit } from '@/canon/dialkit'
import { sourceDraftStore } from '@/canon/source-draft'
import { DraftVerdict } from './draft-verdict'
import { AnatomyOverlay, type AnatomyMode } from './anatomy-overlay'
import { Hint, Label, ThemeToggle } from './chrome'
import { FitFrame } from './fit-frame'
import { isTypingTarget, useTheme } from './hooks'

const modes: AnatomyMode[] = ['ui', 'skeleton', 'guides']
const modeLabels: Record<AnatomyMode, string> = { ui: 'UI', skeleton: 'Skeleton', guides: 'Guides' }

export function SpecimenPage({ specimen }: { specimen: Specimen }) {
  const [mode, setMode] = useState<AnatomyMode>('ui')
  const { dark } = useTheme()
  const specimens = useEverything()
  const index = specimens.findIndex((item) => item.slug === specimen.slug)
  const { Component } = specimen
  const source = specimen.sourceDraft
  const sourceId = source?.id
  const repositoryId = source?.repositoryId
  const commit = source?.designSystemCommit
  const path = source?.manifest.source.path
  const exportName = source?.manifest.source.exportName
  const history = importHistory(importRevisions, { path, exportName, draftId: sourceId, commit, repositoryId })
  const head = history.at(-1)
  const historyKey = sourceId && head ? `canon.import-history.${sourceId}.${head.id}` : undefined
  const [selection, setSelection] = useState<{ key: string; revision: string }>()
  const stored = historyKey && (selection?.key === historyKey ? selection.revision : sessionStorage.getItem(historyKey))
  const previousUndo = sourceId && head && stored == null && sessionStorage.getItem(`canon.import-edit.${sourceId}.${head.id}`) === 'undone'
  const storedIndex = history.findIndex((entry) => entry.id === stored)
  const cursor = stored === 'base' || previousUndo ? -1 : storedIndex >= 0 ? storedIndex : history.length - 1
  const revision = history[cursor]?.id
  function moveRevision(index: number) {
    if (!historyKey) return
    const next = history[index]?.id ?? 'base'
    sessionStorage.setItem(historyKey, next)
    setSelection({ key: historyKey, revision: next })
  }
  const [editors, setEditors] = useState<{ draftId: string; revision?: string; border?: BorderEvidence; previewModule?: string; frame?: FramePreview; layers?: WorkbenchLayer[]; error?: string }>()
  useEffect(() => {
    if (!sourceId) return
    const controller = new AbortController()
    void fetch('/__lab/draft/preview-module', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ repositoryId, commit, path, exportName, revision, draftId: sourceId }),
    }).then((response) => response.json()).then((result: { border?: BorderEvidence; previewModule?: string; frame?: FramePreview; layers?: WorkbenchLayer[]; error?: string }) => {
      if (!controller.signal.aborted) setEditors((previous) => ({
        ...(result.error && previous?.draftId === sourceId ? previous : {}), draftId: sourceId, revision, ...result,
      }))
    }).catch(() => {
      if (!controller.signal.aborted) setEditors({ draftId: sourceId, revision, error: 'Could not load the source revision.' })
    })
    return () => controller.abort()
  }, [sourceId, repositoryId, commit, path, exportName, revision])
  const activeEditors = editors?.draftId === sourceId ? editors : undefined
  const revisionPending = !activeEditors || activeEditors.revision !== revision
  const border = activeEditors?.border
  const layers = activeEditors?.layers ?? (source ? [{ id: 'root', label: source.manifest.name, source: source.manifest.source, editor: border }] : [])
  const [selectedLayer, setSelectedLayer] = useState<{ draftId: string; id: string }>()
  const layer = (selectedLayer?.draftId === sourceId && layers.find(({ id }) => id === selectedLayer?.id))
    || layers.findLast(({ editor }) => editor) || layers[0]
  function selectLayer(id: string) {
    if (sourceId) setSelectedLayer({ draftId: sourceId, id })
  }
  const layerId = layer?.id
  const updateSourceValues = useCallback((values: Record<string, unknown>) => {
    if (!sourceId) return
    if (layerId !== 'content') {
      sourceDraftStore.updateValues(sourceId, values)
      return
    }
    const current = sourceDraftStore.snapshot().find(({ id }) => id === sourceId)?.values.workbenchContent
    sourceDraftStore.updateValues(sourceId, {
      workbenchContent: { ...(typeof current === 'object' ? current : {}), ...values },
    })
  }, [sourceId, layerId])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
      const key = event.key.toLowerCase()
      const step = (delta: number) => (location.hash = `#/s/${specimens[(index + delta + specimens.length) % specimens.length].slug}`)
      if (event.key === 'ArrowRight') step(1)
      else if (event.key === 'ArrowLeft') step(-1)
      else if (event.key === 'Escape') location.hash = ''
      else if (key === 'g' && specimen.kind === 'breakdown') setMode((current) => modes[(modes.indexOf(current) + 1) % modes.length])
      else return
      event.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [index, specimen.kind, specimens])

  return (
    <div className="grid h-dvh grid-rows-[auto_1fr_auto]">
      <header className="flex h-14 items-center gap-3 px-4">
        <Hint label="Back to the lab" keys="Esc">
          <Button variant="ghost" size="sm" asChild>
            <a href="#/">
              <ArrowLeftIcon data-icon="inline-start" />
              Lab
            </a>
          </Button>
        </Hint>
        <Separator orientation="vertical" className="h-4!" />
        <h1>
          <Label>{specimen.name}</Label>
        </h1>
        <span className="truncate text-[13px] text-muted-foreground">{specimen.idea}</span>
        <div className="ml-auto flex items-center gap-2">
          {specimen.kind === 'breakdown' && (
          <Hint label="Cycle anatomy" keys="G">
            <ToggleGroup type="single" variant="segmented" size="sm" spacing={0} value={mode} onValueChange={(value) => value && setMode(value as AnatomyMode)} aria-label="Anatomy view">
              {modes.map((value) => (
                <ToggleGroupItem key={value} value={value} className="px-3">
                  {modeLabels[value]}
                </ToggleGroupItem>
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
          {specimen.sourceDraft?.status === 'temporary' && <DraftVerdict specimen={specimen} />}
          <ThemeToggle />
        </div>
      </header>

      <main className={cn('relative grid min-h-0', source && 'grid-rows-[auto_minmax(0,1fr)] gap-2 px-2 md:grid-cols-[var(--spacing-issue-rail)_minmax(0,1fr)] md:grid-rows-1')}>
        {source && layer && <WorkbenchLayers key={source.id} layers={layers} selectedId={layer.id} onSelect={selectLayer} issues={source.issues} />}
        <FitFrame
          width={specimen.width}
          height={specimen.height}
          padding={specimen.bleed ? 0 : 48}
          className={cn('mx-3 rounded-[20px] shadow-inset', specimen.bleed ? 'bg-background' : 'bg-canvas dot-field')}
        >
          <AnatomyOverlay key={specimen.slug} mode={mode}>
            {source ? <ConnectedPreview key={source.id} draftId={source.id} border={border} previewModule={activeEditors?.previewModule} frame={activeEditors?.frame}
              layer={layer} onSelectLayer={selectLayer} layers={layers} revisionError={activeEditors?.error}
              undo={history[cursor] ? { label: history[cursor].label, run: () => moveRevision(cursor - 1) } : undefined}
              redo={history[cursor + 1] ? { label: history[cursor + 1].label, run: () => moveRevision(cursor + 1) } : undefined}
              revisionPending={revisionPending} /> : <Component />}
          </AnatomyOverlay>
        </FitFrame>
      </main>

      <aside aria-label="Tuning">
        {source && activeEditors && layer && (layer.id === 'root' || layer.editor) &&
          <SourceDialkit key={`${source.id}:${layer.id}`} draftId={layer.id === 'content' ? `${source.id}-content` : source.id}
            name={layer.id === 'content' ? layer.source.exportName : source.manifest.name} title={layer.id === 'root' ? undefined : layer.label}
            controls={source.controls} border={layer.editor} onChange={updateSourceValues} />}
        <DialRoot position="bottom-right" theme={dark ? "dark" : "light"} />
      </aside>
      <footer className="flex h-11 items-center px-5 font-mono text-[11px] text-muted-foreground tabular">
        {index + 1} of {specimens.length}, {specimen.name.toLowerCase()}{specimen.kind === 'breakdown' ? `, ${modeLabels[mode].toLowerCase()}` : ''}
        <span className="ml-auto">← → specimens{specimen.kind === 'breakdown' ? ' · G anatomy' : ''} · T theme</span>
      </footer>
    </div>
  )
}
