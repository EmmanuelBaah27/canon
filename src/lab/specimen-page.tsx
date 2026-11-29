import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { DialRoot, DialStore } from 'dialkit'
import 'dialkit/styles.css'
import './workbench-panels.css'
import { ConnectedPreview } from '@/canon/connected-preview'
import type { BorderEvidence } from '@/canon/visual-editors'
import type { FramePreview } from '@/canon/external-preview-frame'
import importRevisions from '@/canon/import-revisions.json'
import { importHistory } from '@/canon/import-revision-history'
import { cn } from '@/lib/utils'
import { useEverything, type Specimen } from '@/specimens'
import type { PreviewAxis } from '../../packages/runtime/src/preview-axis'
import { workbenchValues } from '@/canon/workbench-selection'
import { WorkbenchToolbar } from '@/canon/workbench-toolbar'
import { RenderedLayerBoundary } from '@/canon/rendered-layer-boundary'
import type { RenderedLayer } from '@/canon/rendered-layers'
import { WorkbenchLayers, type WorkbenchLayer } from '@/canon/workbench-layers'
import { hasDialControls } from '@/canon/dialkit-model'
import type { LocalWorkbenchChoices, LocalWorkbenchValues } from '@/canon/local-workbench'
import type { VisualControl } from '@/canon/visual-source'
import { SourceDialkit } from '@/canon/dialkit'
import { sourceDraftStore } from '@/canon/source-draft'
import { AnatomyOverlay, type AnatomyMode } from './anatomy-overlay'
import { anatomyModes, WorkbenchShell } from './workbench-shell'
import { WorkbenchViewport } from './workbench-viewport'
import { isTypingTarget, useTheme } from './hooks'

type PreviewEditors = {
  border?: BorderEvidence
  previewModule?: string
  frame?: FramePreview
  layers?: WorkbenchLayer[]
  axes?: PreviewAxis[]
  visualControls?: VisualControl[]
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
const mediumQuery = '(min-width: 48rem)'
const isMedium = () => window.matchMedia(mediumQuery).matches
function subscribeToMedium(listener: () => void) {
  const query = window.matchMedia(mediumQuery)
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

const subscribeToDialPanels = (listener: () => void) => DialStore.subscribeGlobal(listener)
const registeredDialPanels = () => DialStore.getPanels('panel').length

export function SpecimenPage({ specimen }: { specimen: Specimen }) {
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [mode, setMode] = useState<AnatomyMode>('ui')
  const { dark } = useTheme()
  const dialPanelCount = useSyncExternalStore(subscribeToDialPanels, registeredDialPanels, () => 0)
  const medium = useSyncExternalStore(subscribeToMedium, isMedium, () => false)
  const docked = useSyncExternalStore(subscribeToDockedLayout, isDockedLayout, () => true)
  const [layerVisibility, setLayersOpen] = useState({ docked: true, floating: false })
  const layout = docked ? 'docked' : 'floating'
  const layersOpen = layerVisibility[layout]
  const specimens = useEverything()
  const index = specimens.findIndex((item) => item.slug === specimen.slug)
  const { Component } = specimen
  const source = specimen.sourceDraft
  const sourceId = source?.id
  const localWorkbench = import.meta.env.DEV ? specimen.workbench : undefined
  const workbenchId = sourceId ?? specimen.slug
  const [localSelection, setLocalSelection] = useState<{ slug: string; id: string }>()
  const [localChoices, setLocalChoices] = useState<Record<string, LocalWorkbenchChoices>>({})
  const [localValuesByContext, setLocalValues] = useState<LocalWorkbenchValues>({})
  const [copyStatus, setCopyStatus] = useState('')
  const [localRevisionSelection, setLocalRevision] = useState<{ slug: string; head: string; id: string }>()
  const localRevisions = localWorkbench?.revisions
  const localHead = localRevisions?.ids.at(-1)
  const requestedRevision = localRevisionSelection?.slug === specimen.slug && localRevisionSelection.head === localHead
    ? localRevisionSelection.id : localHead
  const localCursor = requestedRevision ? localRevisions?.ids.indexOf(requestedRevision) ?? -1 : -1
  const localRevision = localRevisions?.ids[localCursor] ?? localHead
  const localSelected = localSelection?.slug === specimen.slug ? localSelection.id : undefined
  const localRoot = localWorkbench?.layers.find(({ id }) => id === localWorkbench.rootId)
  const localLayer = localWorkbench?.layers.find(({ id }) => id === localSelected) ?? localRoot
  const localChoiceSet = localChoices[specimen.slug] ?? {}
  const localLayerOptions = localLayer ? localChoiceSet[localLayer.id] ?? {} : {}
  const localContext = { dark, medium, revision: localRevision }
  const localEditor = localLayer && localWorkbench?.describe(localLayer.id, localLayerOptions, localContext)
  const localKey = (id: string) => JSON.stringify([specimen.slug, localRevision, id, localChoiceSet[id] ?? {}])
  const localEditorKey = localLayer ? localKey(localLayer.id) : ''
  const localValues = Object.fromEntries((localWorkbench?.layers ?? []).map(({ id }) => [id, localValuesByContext[localKey(id)] ?? {}]))
  const LocalPreview = localWorkbench?.Preview
  const [rootDefinition, setRootDefinition] = useState<{ slug: string; axes: PreviewAxis[] }>()
  const rootAxes = rootDefinition?.slug === specimen.slug ? rootDefinition.axes : []
  const rootOptions = localChoiceSet.root ?? {}
  const rootProps = Object.assign({}, ...rootAxes.map((axis) =>
    (axis.options.find(({ id }) => id === rootOptions[axis.id]) ?? axis.options.find(({ id }) => id === axis.defaultId))?.props))
  useEffect(() => {
    if (source || localWorkbench || !import.meta.env.DEV) return
    const controller = new AbortController()
    void fetch('/__lab/workbench/root-axes', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ slug: specimen.slug, exportName: Component.name }),
    }).then((response) => response.ok ? response.json() : { axes: [] }).then(({ axes }: { axes: PreviewAxis[] }) => {
      if (!controller.signal.aborted) setRootDefinition({ slug: specimen.slug, axes })
    }).catch(() => {})
    return () => controller.abort()
  }, [source, localWorkbench, specimen.slug, Component])

  function chooseLocalAxis(id: string, axis: string, value: string) {
    setLocalChoices((current) => ({ ...current, [specimen.slug]: {
      ...current[specimen.slug], [id]: { ...current[specimen.slug]?.[id], [axis]: value },
    } }))
  }

  function selectLocalLayer(id: string) {
    setLocalSelection({ slug: specimen.slug, id })
  }

  function moveLocalRevision(index: number) {
    const id = localRevisions?.ids[index]
    if (id && localHead) setLocalRevision({ slug: specimen.slug, head: localHead, id })
  }

  const updateLocalValues = useCallback((values: Record<string, unknown>) => {
    setLocalValues((previous) => {
      const current = previous[localEditorKey] ?? {}
      return { ...previous, [localEditorKey]: { ...current, ...values,
        ...(values.visualSlots ? { visualSlots: { ...workbenchValues(current, 'visualSlots'), ...workbenchValues(values, 'visualSlots') } } : {}),
      } }
    })
  }, [localEditorKey])
  async function copyLocalCode() {
    try {
      const patch = localWorkbench?.copyCode?.(localValues)
      if (!patch) { setCopyStatus('No source edits to copy for this configuration.'); return }
      await navigator.clipboard.writeText(patch)
      setCopyStatus('Code copied.')
    } catch {
      setCopyStatus('Could not copy the source edits.')
    }
  }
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
  const editorKey = JSON.stringify([variant, size, state, dark, medium])
  const [editors, setEditors] = useState<PreviewEditors & { draftId: string; revision?: string; editorKey: string }>()
  const activeEditors = editors?.draftId === sourceId ? editors : undefined
  const revisionPending = !activeEditors || activeEditors.revision !== revision
  const previewResolved = !revisionPending && !activeEditors?.error && (activeEditors?.previewModule || activeEditors?.frame)
  const issues = source?.issues.filter((issue) => !previewResolved || issue.id !== `preview-reconstruction:${source.manifest.id}`) ?? []
  const configurationPending = activeEditors?.editorKey !== editorKey
  const axes = activeEditors?.axes ?? []
  const connectedRootId = activeEditors?.layers?.[0]?.id ?? 'root'
  const [partConfiguration, setPartConfiguration] = useState<Record<string, Record<string, string>>>({})
  const partOptions = (id: string) => partConfiguration[`${sourceId}:${id}`] ?? {}
  const partProps = Object.fromEntries((activeEditors?.layers ?? []).filter((entry) => entry.axes?.length).map((entry) => [
    entry.id, Object.assign({}, ...entry.axes!.map((axis) => (axis.options.find(({ id }) => id === partOptions(entry.id)[axis.id])
      ?? axis.options.find(({ id }) => id === axis.defaultId))?.props)),
  ]))
  const overrides = axes.filter((axis) => axis.options.some(({ id }) => id === choices[axis.id] && id !== axis.defaultId))
  const scope = overrides.length ? 'workbench-config:' + JSON.stringify(overrides.map(({ id }) => [id, choices[id]])) : undefined
  const visualKey = JSON.stringify(workbenchValues(workbenchValues(source?.values ?? {}, scope), 'visualSlots'))
  useEffect(() => {
    if (!sourceId) return
    const controller = new AbortController()
    void fetch('/__lab/draft/preview-module', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ repositoryId, commit, path, exportName, revision, draftId: sourceId, variant, size, state, dark, medium, visualSlots: JSON.parse(visualKey) }),
    }).then((response) => response.json()).then((result: PreviewEditors) => {
      if (!controller.signal.aborted) setEditors((previous) => ({
        ...(result.error && previous?.draftId === sourceId ? previous : {}), draftId: sourceId, revision, editorKey, ...result,
      }))
    }).catch(() => {
      if (!controller.signal.aborted) setEditors({ draftId: sourceId, revision, editorKey, error: 'Could not load the source revision.' })
    })
    return () => controller.abort()
  }, [sourceId, repositoryId, commit, path, exportName, revision, variant, size, state, dark, medium, visualKey, editorKey])
  const previewProps = Object.assign({}, ...axes.map((axis) =>
    (axis.options.find(({ id }) => id === choices[axis.id]) ?? axis.options.find(({ id }) => id === axis.defaultId))?.props))
  const toolbarControls = new Set<string>(['preview-state', ...axes.map(({ id }) => id),
    ...axes.flatMap(({ options }) => options.flatMap(({ props }) => Object.keys(props)))])
  const dialControls = source?.controls.filter(({ id }) => !toolbarControls.has(id)) ?? []
  const border = activeEditors?.border
  const allLayers = activeEditors?.layers ?? (source ? [{ id: 'root', label: source.manifest.name, source: source.manifest.source, editor: border }] : [])
  const renderedBase = localWorkbench?.layers ?? (source ? allLayers : [{ id: 'root', label: specimen.name }])
  const visibleLayers = activeEditors?.layers && previewProps.open === false
    ? renderedBase.filter(({ id }) => id === 'menu' || id === 'trigger') : renderedBase
  const [rendered, setRendered] = useState<{ draftId: string; layers: RenderedLayer[] }>()
  const updateRenderedLayers = useCallback((children: RenderedLayer[]) => {
    setRendered((current) => current && current.draftId === workbenchId && JSON.stringify(current.layers) === JSON.stringify(children)
      ? current : { draftId: workbenchId, layers: children })
  }, [workbenchId])
  const renderedChildren = rendered?.draftId === workbenchId ? rendered.layers : []
  const layers: WorkbenchLayer[] = visibleLayers.flatMap((layer: WorkbenchLayer) => {
    const current = layer.id === 'item' && partProps.item?.variant === 'default' ? { ...layer, editor: undefined } : layer
    const children = renderedChildren.filter(({ id, parentId }) => parentId === layer.id || id.startsWith(`rendered:${layer.id}/`))
    return [current, ...children.map((child) => ({ ...child, source: layer.source }))]
  })
  const [selectedLayer, setSelectedLayer] = useState<{ draftId: string; path: string[] }>()
  const selectableLayers = activeEditors
    ? layers.filter(({ id, editor, axes: layerAxes }) => (id === 'root' && Boolean(activeEditors.visualControls?.length))
      || (id === connectedRootId && axes.length > 0) || Boolean(layerAxes?.length)
      || hasDialControls(id === 'root' ? dialControls : [], editor))
    : !source && !localWorkbench && (dialPanelCount || rootAxes.length) ? layers.filter(({ id }) => id === 'root') : []
  const selectionPath = selectedLayer?.draftId === workbenchId ? selectedLayer?.path ?? [] : []
  const layer = selectionPath.map((id) => selectableLayers.find((entry) => entry.id === id)).find(Boolean)
    ?? (selectionPath.length ? undefined : selectableLayers.at(-1))
  function selectLayer(id: string) {
    if (!selectableLayers.some((entry) => entry.id === id)) return
    const path = [id]
    let parent = allLayers.find((entry) => entry.id === id)?.parentId
    while (parent && !path.includes(parent)) {
      path.push(parent)
      const parentId = parent
      parent = allLayers.find((entry) => entry.id === parentId)?.parentId
    }
    setSelectedLayer({ draftId: workbenchId, path })
  }
  const layerId = layer?.id
  const toolbarAxes = sourceId
    ? layerId === connectedRootId ? axes : layer?.axes ?? []
    : localWorkbench ? localEditor?.axes ?? [] : layerId === 'root' ? rootAxes : []
  const toolbarChoices = sourceId
    ? layerId === connectedRootId ? choices : layerId ? partOptions(layerId) : {}
    : localWorkbench ? localLayerOptions : rootOptions
  function chooseLayerAxis(axis: PreviewAxis['id'], value: string) {
    if (!sourceId) {
      chooseLocalAxis(localLayer?.id ?? 'root', axis, value)
    } else if (layerId === connectedRootId) {
      setConfiguration({ draftId: sourceId, choices: { ...choices, [axis]: value } })
    } else if (layerId) {
      const key = `${sourceId}:${layerId}`
      setPartConfiguration((previous) => ({ ...previous, [key]: { ...previous[key], [axis]: value } }))
    }
  }
  const updateSourceValues = useCallback((values: Record<string, unknown>) => {
    if (!sourceId) return
    const saved = sourceDraftStore.snapshot().find(({ id }) => id === sourceId)
    const previous = workbenchValues(saved?.values ?? {}, scope)
    const merged = values.visualSlots && typeof values.visualSlots === 'object'
      ? { ...values, visualSlots: { ...workbenchValues(previous, 'visualSlots'), ...values.visualSlots } }
      : values
    const next = layerId === 'content'
      ? { workbenchContent: { ...workbenchValues(previous, 'workbenchContent'), ...merged } }
      : merged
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
      else if (key === 'g' && specimen.kind === 'breakdown') setMode((current) => anatomyModes[(anatomyModes.indexOf(current) + 1) % anatomyModes.length])
      else return
      event.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [index, specimen.kind, specimens])

  const historyActions = source ? {
    pending: revisionPending,
    undo: history[cursor] && { label: history[cursor].label, run: () => moveRevision(cursor - 1) },
    redo: history[cursor + 1] && { label: history[cursor + 1].label, run: () => moveRevision(cursor + 1) },
  } : {
    pending: false,
    undo: localRevisions && localCursor > 0 ? { label: localRevisions.label, run: () => moveLocalRevision(localCursor - 1) } : undefined,
    redo: localRevisions && localCursor >= 0 && localCursor < localRevisions.ids.length - 1
      ? { label: localRevisions.label, run: () => moveLocalRevision(localCursor + 1) } : undefined,
  }
  const sourceAction = source && (layer || revision) ? {
    kind: 'review' as const,
    review: { draft: source, part: layer?.source?.exportName ?? source.manifest.source.exportName,
      choices: toolbarChoices, sourceRevision: revision, dark, medium,
      values: layerId === 'content' ? workbenchValues(workbenchValues(source.values, scope), 'workbenchContent') : workbenchValues(source.values, scope) },
  } : localWorkbench?.copyCode ? { kind: 'copy' as const, run: () => void copyLocalCode() } : undefined

  return (
    <WorkbenchShell specimen={specimen} dark={dark} index={index} count={specimens.length} mode={mode} onMode={setMode}
      history={historyActions} sourceAction={sourceAction} layersOpen={layersOpen} setZoomHost={setZoomHost}
      status={localWorkbench ? copyStatus : undefined}>
      {source && layer && (layer.editor || layer.id === 'root' && (activeEditors?.visualControls?.length || dialControls.length)) && !configurationPending && !activeEditors?.error &&
        <SourceDialkit key={`${source.id}:${layer.id}:${scope ?? ''}`}
          draftId={[source.id, layer.id === 'content' ? 'content' : undefined, scope].filter(Boolean).join('-')}
          name={layer.id === 'content' ? layer.source?.exportName ?? source.manifest.name : source.manifest.name} title={layer.id === 'root' ? undefined : layer.label}
          controls={dialControls} border={layer.editor} visualControls={layer.id === 'root' ? activeEditors?.visualControls : undefined} onChange={updateSourceValues} />}
      {localLayer && localEditor && <SourceDialkit key={localEditorKey} draftId={localRevision ? specimen.slug + '-' + localRevision : localEditorKey} name={localLayer.label}
        controls={[]} border={localEditor.editor} visualControls={localEditor.properties} onChange={updateLocalValues} />}
      <WorkbenchLayers key={workbenchId} layers={layers}
        selectableLayers={localWorkbench?.layers ?? selectableLayers} selectedId={localLayer?.id ?? layer?.id}
        onSelect={localWorkbench ? selectLocalLayer : selectLayer} issues={issues}
        dark={dark} open={layersOpen} onOpenChange={(open) => setLayersOpen((previous) => ({ ...previous, [layout]: open }))} />
      <WorkbenchViewport key={`canvas:${workbenchId}`} zoomHost={zoomHost}
        overlay={<WorkbenchToolbar axes={toolbarAxes} choices={toolbarChoices} onChoose={chooseLayerAxis} />}
        width={specimen.width}
        height={specimen.height}
        padding={specimen.bleed ? 0 : 48}
        className={cn('mx-3 rounded-(--radius-shell) shadow-inset', specimen.bleed ? 'bg-background' : 'bg-canvas dot-field')}
      >
        <AnatomyOverlay key={specimen.slug} mode={mode}>
          {source ? <ConnectedPreview key={source.id} draftId={source.id} border={border} previewModule={activeEditors?.previewModule} frame={activeEditors?.frame}
            previewProps={previewProps} partProps={partProps} valueScope={scope} toolbarControls={toolbarControls} layer={layer} onSelectLayer={selectLayer} onRenderedLayers={updateRenderedLayers} layers={layers} revisionError={activeEditors?.error}
            /> : LocalPreview && localLayer
              ? <LocalPreview layerId={localLayer.id} revision={localRevision} onSelectLayer={selectLocalLayer} onRenderedLayers={updateRenderedLayers} choices={localChoiceSet} values={localValues} />
              : <RenderedLayerBoundary onLayers={updateRenderedLayers}><Component {...rootProps} /></RenderedLayerBoundary>}
        </AnatomyOverlay>
      </WorkbenchViewport>
      <aside aria-label="Tuning" className="workbench-tuning relative z-60 hidden min-h-0 min-w-0 max-w-(--spacing-issue-rail) lg:block">
        <DialRoot key={docked ? 'docked' : 'floating'} mode={docked ? 'inline' : 'popover'}
          defaultOpen={docked} position="bottom-right" theme={dark ? 'dark' : 'light'} />
      </aside>
    </WorkbenchShell>
  )
}
