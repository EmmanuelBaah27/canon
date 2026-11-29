import { ArrowLeftIcon, ClapperboardIcon } from 'lucide-react'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { DialRoot } from 'dialkit'
import 'dialkit/styles.css'
import './workbench-panels.css'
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
import type { PreviewAxis } from '../../packages/runtime/src/preview-axis'
import { workbenchValues } from '@/canon/workbench-selection'
import { WorkbenchToolbar } from '@/canon/workbench-toolbar'
import type { RenderedLayer } from '@/canon/rendered-layers'
import { WorkbenchLayers, type WorkbenchLayer } from '@/canon/workbench-layers'
import { hasDialControls } from '@/canon/dialkit-model'
import { SourceApproval } from '@/canon/source-approval'
import { SourceDialkit } from '@/canon/dialkit'
import { sourceDraftStore } from '@/canon/source-draft'
import { DraftVerdict } from './draft-verdict'
import { AnatomyOverlay, type AnatomyMode } from './anatomy-overlay'
import { Hint, Label, ThemeToggle } from './chrome'
import { FitFrame } from './fit-frame'
import { WorkbenchViewport } from './workbench-viewport'
import { isTypingTarget, useTheme } from './hooks'

type PreviewEditors = {
  border?: BorderEvidence
  previewModule?: string
  frame?: FramePreview
  layers?: WorkbenchLayer[]
  axes?: PreviewAxis[]
  error?: string
}

// Keep this media query aligned with the workbench's Tailwind lg layout.
const dockedQuery = '(min-width: 64rem)'
function subscribeToDockedLayout(listener: () => void) {
  const query = window.matchMedia(dockedQuery)
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}
const isDockedLayout = () => window.matchMedia(dockedQuery).matches

const modes: AnatomyMode[] = ['ui', 'skeleton', 'guides']
const modeLabels: Record<AnatomyMode, string> = { ui: 'UI', skeleton: 'Skeleton', guides: 'Guides' }

export function SpecimenPage({ specimen }: { specimen: Specimen }) {
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [mode, setMode] = useState<AnatomyMode>('ui')
  const { dark } = useTheme()
  const docked = useSyncExternalStore(subscribeToDockedLayout, isDockedLayout, () => true)
  const [layerVisibility, setLayersOpen] = useState({ docked: true, floating: false })
  const layout = docked ? 'docked' : 'floating'
  const layersOpen = layerVisibility[layout]
  const specimens = useEverything()
  const index = specimens.findIndex((item) => item.slug === specimen.slug)
  const { Component } = specimen
  const source = specimen.sourceDraft
  const sourceId = source?.id
  const Frame = source ? WorkbenchViewport : FitFrame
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
  const [configuration, setConfiguration] = useState<{ draftId: string; choices: Record<string, string> }>()
  const choices = configuration?.draftId === sourceId ? configuration?.choices ?? {} : {}
  const { variant, size, state } = choices
  const editorKey = JSON.stringify([variant, size, state])
  const [editors, setEditors] = useState<PreviewEditors & { draftId: string; revision?: string; editorKey: string }>()
  useEffect(() => {
    if (!sourceId) return
    const controller = new AbortController()
    void fetch('/__lab/draft/preview-module', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ repositoryId, commit, path, exportName, revision, draftId: sourceId, variant, size, state }),
    }).then((response) => response.json()).then((result: PreviewEditors) => {
      if (!controller.signal.aborted) setEditors((previous) => ({
        ...(result.error && previous?.draftId === sourceId ? previous : {}), draftId: sourceId, revision, editorKey, ...result,
      }))
    }).catch(() => {
      if (!controller.signal.aborted) setEditors({ draftId: sourceId, revision, editorKey, error: 'Could not load the source revision.' })
    })
    return () => controller.abort()
  }, [sourceId, repositoryId, commit, path, exportName, revision, variant, size, state, editorKey])
  const activeEditors = editors?.draftId === sourceId ? editors : undefined
  const revisionPending = !activeEditors || activeEditors.revision !== revision
  const previewResolved = !revisionPending && !activeEditors?.error && (activeEditors?.previewModule || activeEditors?.frame)
  const issues = source?.issues.filter((issue) => !previewResolved || issue.id !== `preview-reconstruction:${source.manifest.id}`) ?? []
  const configurationPending = activeEditors?.editorKey !== editorKey
  const axes = activeEditors?.axes ?? []
  const overrides = axes.filter((axis) => axis.options.some(({ id }) => id === choices[axis.id] && id !== axis.defaultId))
  const scope = overrides.length ? 'workbench-config:' + JSON.stringify(overrides.map(({ id }) => [id, choices[id]])) : undefined
  const previewProps = Object.assign({}, ...axes.map((axis) =>
    (axis.options.find(({ id }) => id === choices[axis.id]) ?? axis.options.find(({ id }) => id === axis.defaultId))?.props))
  const toolbarControls = new Set<string>(['preview-state', ...axes.map(({ id }) => id),
    ...axes.flatMap(({ options }) => options.flatMap(({ props }) => Object.keys(props)))])
  const dialControls = source?.controls.filter(({ id }) => !toolbarControls.has(id)) ?? []
  const border = activeEditors?.border
  const allLayers = activeEditors?.layers ?? (source ? [{ id: 'root', label: source.manifest.name, source: source.manifest.source, editor: border }] : [])
  const visibleLayers = activeEditors?.layers && previewProps.open === false
    ? allLayers.filter(({ id }) => id === 'menu' || id === 'trigger') : allLayers
  const [rendered, setRendered] = useState<{ draftId?: string; layers: RenderedLayer[] }>()
  const updateRenderedLayers = useCallback((children: RenderedLayer[]) => {
    setRendered((current) => current && current.draftId === sourceId && JSON.stringify(current.layers) === JSON.stringify(children)
      ? current : { draftId: sourceId, layers: children })
  }, [sourceId])
  const renderedChildren = rendered?.draftId === sourceId ? rendered?.layers ?? [] : []
  const layers: WorkbenchLayer[] = source ? visibleLayers.flatMap((layer) => {
    const children = renderedChildren.filter(({ id, parentId }) => parentId === layer.id || id.startsWith(`rendered:${layer.id}/`))
    return [layer, ...children.map((child) => ({ ...child, source: layer.source }))]
  }) : visibleLayers
  const [selectedLayer, setSelectedLayer] = useState<{ draftId: string; path: string[] }>()
  const selectableLayers = activeEditors
    ? layers.filter(({ id, editor }) => hasDialControls(id === 'root' ? dialControls : [], editor))
    : []
  const selectionPath = selectedLayer?.draftId === sourceId ? selectedLayer?.path ?? [] : []
  const layer = selectionPath.map((id) => selectableLayers.find((entry) => entry.id === id)).find(Boolean)
    ?? (selectionPath.length ? undefined : selectableLayers.at(-1))
  function selectLayer(id: string) {
    if (!sourceId || !selectableLayers.some((entry) => entry.id === id)) return
    const path = [id]
    let parent = allLayers.find((entry) => entry.id === id)?.parentId
    while (parent && !path.includes(parent)) {
      path.push(parent)
      const parentId = parent
      parent = allLayers.find((entry) => entry.id === parentId)?.parentId
    }
    setSelectedLayer({ draftId: sourceId, path })
  }
  const layerId = layer?.id
  const updateSourceValues = useCallback((values: Record<string, unknown>) => {
    if (!sourceId) return
    const saved = sourceDraftStore.snapshot().find(({ id }) => id === sourceId)
    const previous = workbenchValues(saved?.values ?? {}, scope)
    const next = layerId === 'content'
      ? { workbenchContent: { ...workbenchValues(previous, 'workbenchContent'), ...values } }
      : values
    sourceDraftStore.updateValues(sourceId, scope ? { [scope]: { ...previous, ...next } } : next)
  }, [sourceId, layerId, scope])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
      if (event.target instanceof Element && event.target.closest('[data-preview-configuration], [role="menu"], [role="dialog"]')) return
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
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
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
          {source && (layer || revision) && <SourceApproval key={source.id}
            draft={source} part={layer?.source.exportName ?? source.manifest.source.exportName}
            choices={choices} sourceRevision={revision}
            values={layerId === 'content' ? workbenchValues(workbenchValues(source.values, scope), 'workbenchContent') : workbenchValues(source.values, scope)} />}
          {specimen.sourceDraft?.status === 'temporary' && <DraftVerdict specimen={specimen} />}
          <ThemeToggle />
        </div>
      </header>

      <main data-workbench-panels={source ? '' : undefined} className={cn('relative grid min-h-0', source && 'workbench-panel-grid gap-2 px-2',
        source && (layersOpen
          ? 'lg:grid-cols-[var(--spacing-issue-rail)_minmax(0,1fr)_var(--spacing-issue-rail)]'
          : 'lg:grid-cols-[var(--spacing-issue-rail-collapsed)_minmax(0,1fr)_var(--spacing-issue-rail)]'))}>
        {source && layer && !configurationPending && !activeEditors?.error &&
          <SourceDialkit key={`${source.id}:${layer.id}:${scope ?? ''}`}
            draftId={[source.id, layer.id === 'content' ? 'content' : undefined, scope].filter(Boolean).join('-')}
            name={layer.id === 'content' ? layer.source.exportName : source.manifest.name} title={layer.id === 'root' ? undefined : layer.label}
            controls={dialControls} border={layer.editor} onChange={updateSourceValues} />}
        {source && <WorkbenchLayers key={source.id} layers={layers} selectableLayers={selectableLayers} selectedId={layer?.id} onSelect={selectLayer} issues={issues}
          dark={dark} open={layersOpen} onOpenChange={(open) => setLayersOpen((previous) => ({ ...previous, [layout]: open }))} />}
        <Frame key={`canvas:${sourceId ?? specimen.slug}`} {...(source ? { zoomHost } : {})}
          overlay={sourceId && <WorkbenchToolbar axes={axes} choices={choices} onChoose={(axis, value) =>
            setConfiguration({ draftId: sourceId, choices: { ...choices, [axis]: value } })} />}
          width={specimen.width}
          height={specimen.height}
          padding={specimen.bleed ? 0 : 48}
          className={cn('mx-3 rounded-[20px] shadow-inset', specimen.bleed ? 'bg-background' : 'bg-canvas dot-field')}
        >
          <AnatomyOverlay key={specimen.slug} mode={mode}>
            {source ? <ConnectedPreview key={source.id} draftId={source.id} border={border} previewModule={activeEditors?.previewModule} frame={activeEditors?.frame}
              previewProps={previewProps} valueScope={scope} toolbarControls={toolbarControls} layer={layer} onSelectLayer={selectLayer} onRenderedLayers={updateRenderedLayers} layers={layers} revisionError={activeEditors?.error}
              undo={history[cursor] ? { label: history[cursor].label, run: () => moveRevision(cursor - 1) } : undefined}
              redo={history[cursor + 1] ? { label: history[cursor + 1].label, run: () => moveRevision(cursor + 1) } : undefined}
              revisionPending={revisionPending} /> : <Component />}
          </AnatomyOverlay>
        </Frame>
        {source && (
          <aside aria-label="Tuning" className="workbench-tuning relative z-60 hidden min-h-0 min-w-0 max-w-(--spacing-issue-rail) lg:block">
            <DialRoot key={docked ? 'docked' : 'floating'} mode={docked ? 'inline' : 'popover'}
              defaultOpen={docked} position="bottom-right" theme={dark ? 'dark' : 'light'} />
          </aside>
        )}
      </main>
      {!source && <DialRoot position="bottom-right" theme={dark ? 'dark' : 'light'} />}
      <footer className="grid h-11 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 bg-background px-4 font-mono text-xs text-muted-foreground tabular">
        <span className="truncate">{index + 1} of {specimens.length}, {specimen.name.toLowerCase()}{specimen.kind === 'breakdown' ? `, ${modeLabels[mode].toLowerCase()}` : ''}</span>
        <div ref={setZoomHost} />
        <span className="truncate text-right">← → specimens{specimen.kind === 'breakdown' ? ' · G anatomy' : ''} · T theme</span>
      </footer>
    </div>
  )
}
