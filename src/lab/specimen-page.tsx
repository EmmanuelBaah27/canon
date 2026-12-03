import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { DialRoot, DialStore } from 'dialkit'
import 'dialkit/styles.css'
import './workbench-panels.css'
import { Button } from '@/components/ui/button'
import { ChevronDownIcon } from '@/components/ui/icons'
import type { Issue } from '@canon/core'
import { ConnectedPreview } from '@/canon/connected-preview'
import { borderVisibleByDefault, type BorderEvidence } from '@/canon/visual-editors'
import type { FramePreview } from '@/canon/external-preview-frame'
import importRevisions from '@/canon/import-revisions.json'
import { importHistory } from '@/canon/import-revision-history'
import { cn } from '@/lib/utils'
import { useEverything, type Specimen } from '@/specimens'
import type { PreviewAxis } from '../../packages/runtime/src/preview-axis'
import { workbenchName, workbenchValues } from '@/canon/workbench-selection'
import { WorkbenchToolbar } from '@/canon/workbench-toolbar'
import { RenderedLayerBoundary } from '@/canon/rendered-layer-boundary'
import type { RenderedLayer } from '@/canon/rendered-layers'
import { WorkbenchLayers, type WorkbenchLayer } from '@/canon/workbench-layers'
import { ControlRepairDialog, type RepairEvidence } from '@/canon/control-repair-dialog'
import { hasDialControls, isPreviewProperty } from '@/canon/dialkit-model'
import type { LocalWorkbenchChoices, LocalWorkbenchValues } from '@/canon/local-workbench'
import type { VisualControl } from '@/canon/visual-source'
import { SourceDialkit } from '@/canon/dialkit'
import { sourceDraftStore } from '@/canon/source-draft'
import { AnatomyOverlay, type AnatomyMode } from './anatomy-overlay'
import { anatomyModes, WorkbenchShell } from './workbench-shell'
import { WorkbenchPanel } from './workbench-panel'
import { WorkbenchViewport } from './workbench-viewport'
import { isTypingTarget, useTheme } from './hooks'

type PreviewEditors = {
  discoveryIssues?: Issue[]
  repairEvidence?: RepairEvidence[]
  border?: BorderEvidence
  previewModule?: string
  frame?: FramePreview
  layers?: WorkbenchLayer[]
  axes?: PreviewAxis[]
  visualControls?: VisualControl[]
  slotEditors?: { slot: string; controls: VisualControl[]; editor?: BorderEvidence }[]
  error?: string
}
const overlayMotionAxis: PreviewAxis = {
  id: 'state', defaultId: 'open',
  options: [{ id: 'open', props: { open: true } }, { id: 'closed', props: { open: false } }],
}
type PreviewSnapshot = PreviewEditors & {
  draftId: string
  revision?: string
  editorKey: string
  workingKey?: string
  workingChoices?: Record<string, string>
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
const ignorePendingEdit = () => {}

function workbenchScope(axes: PreviewAxis[], choices: Record<string, string>) {
  const overrides = axes.filter((axis) => axis.options.some(({ id }) => id === choices[axis.id] && id !== axis.defaultId))
  return overrides.length ? 'workbench-config:' + JSON.stringify(overrides.map(({ id }) => [id, choices[id]])) : undefined
}

export function SpecimenPage({ specimen }: { specimen: Specimen }) {
  const [outlineVisible, setOutlineVisible] = useState(true)
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [mode, setMode] = useState<AnatomyMode>('ui')
  const { dark } = useTheme()
  const dialPanelCount = useSyncExternalStore(subscribeToDialPanels, registeredDialPanels, () => 0)
  const medium = useSyncExternalStore(subscribeToMedium, isMedium, () => false)
  const docked = useSyncExternalStore(subscribeToDockedLayout, isDockedLayout, () => true)
  const [layersOpen, setLayersOpen] = useState(true)
  const [tuningOpen, setTuningOpen] = useState(true)
  const [issuesTab, setIssuesTab] = useState<string>()
  const [previewAttempt, setPreviewAttempt] = useState(0)
  const lastWorking = useRef<PreviewSnapshot | undefined>(undefined)
  const specimens = useEverything()
  const index = specimens.findIndex((item) => item.slug === specimen.slug)
  const { Component } = specimen
  const source = specimen.sourceDraft
  const sourceId = source?.id
  const [previewDetails, setPreviewDetails] = useState<{ draftId: string; kind: string }>()
  const onPreviewDetails = useCallback((kind: string) => {
    if (sourceId) setPreviewDetails({ draftId: sourceId, kind })
  }, [sourceId])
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
  async function copyLocalCode(patch: string) {
    try {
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
  const [overlayMotion, setOverlayMotion] = useState<{ draftId: string; open: boolean }>()
  const [repairs, setRepairs] = useState<{ draftId: string; entries: { id: string; label: string; evidence: RepairEvidence }[] }>()
  const [repairDialog, setRepairDialog] = useState<{ scope: string; evidence: RepairEvidence }>()
  const history = [...importHistory(importRevisions, { path, exportName, draftId: sourceId, commit, repositoryId }),
    ...(repairs?.draftId === sourceId ? repairs?.entries ?? [] : [])]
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
  const componentId = source?.manifest.id
  const { arrangement, variant, size, state } = choices
  const editorKey = JSON.stringify([arrangement, variant, size, state, dark, medium])
  const [editors, setEditors] = useState<PreviewSnapshot>()
  const activeEditors = editors?.draftId === sourceId ? editors : undefined
  const [readyRepair, setReadyRepair] = useState<PreviewSnapshot>()
  const selectedRepair = repairs?.draftId === sourceId ? repairs?.entries.find(entry => entry.id === revision) : undefined
  const pendingRepairEvidence = selectedRepair && (readyRepair !== activeEditors || activeEditors?.error)
    ? [selectedRepair.evidence] : []
  const revisionPending = !activeEditors || activeEditors.revision !== revision
  const previewResolved = Boolean(activeEditors?.previewModule || activeEditors?.frame)
  const hasOverlayMotion = Boolean(
    activeEditors?.frame && (
      (path === 'src/components/ui/tooltip.tsx' && exportName === 'Tooltip')
      || (path === 'src/components/ui/dialog.tsx' && exportName === 'Dialog')
      || (path === 'src/components/ui/dropdown-menu.tsx' && exportName === 'DropdownMenu')
    ) || activeEditors?.previewModule && exportName === 'DropdownMenu' && activeEditors.layers?.some(({ id }) => id === 'menu'),
  )
  const overlayOpen = overlayMotion?.draftId !== sourceId || overlayMotion?.open !== false
  const discovery = activeEditors?.discoveryIssues
  const issues: Issue[] = [
    ...source?.issues.filter((issue) => (discovery === undefined || !issue.id.startsWith('evidence:'))
      && ((!previewResolved && !activeEditors?.error) || issue.id !== `preview-reconstruction:${source.manifest.id}`)) ?? [],
    ...discovery ?? [],
    ...(source ? [...new Map([...(activeEditors?.repairEvidence ?? []), ...pendingRepairEvidence]
      .map(evidence => [evidence.slot, evidence])).values()].map((evidence): Issue => ({
      id: 'repair-control:' + evidence.slot, type: 'validation', severity: 'warning',
      target: { kind: 'layer', id: evidence.slot }, createdAt: source.createdAt,
      message: `The ${evidence.slot} layer has no ${evidence.property} control for ${evidence.before}.`,
      resolutionActions: ['repair-in-chat'],
    })) : []),
  ]
  if (activeEditors?.error && source) issues.push({
    id: 'preview-failure', type: 'validation', severity: 'blocker',
    target: { kind: 'component', id: source.manifest.id }, createdAt: source.createdAt,
    message: `Preview could not load. ${activeEditors.error}`,
    resolutionActions: ['review-source'],
  })
  const configurationPending = activeEditors?.editorKey !== editorKey
  const workingChoices = activeEditors?.workingChoices ?? {}
  const axes = activeEditors?.axes ?? []
  const connectedRootId = activeEditors?.layers?.[0]?.id ?? 'root'
  const [partConfiguration, setPartConfiguration] = useState<Record<string, Record<string, string>>>({})
  const partOptions = (id: string) => partConfiguration[`${sourceId}:${id}`] ?? {}
  const partProps = Object.fromEntries((activeEditors?.layers ?? []).filter((entry) => entry.axes?.length).map((entry) => [
    entry.id, Object.assign({}, ...entry.axes!.map((axis) => (axis.options.find(({ id }) => id === partOptions(entry.id)[axis.id])
      ?? axis.options.find(({ id }) => id === axis.defaultId))?.props)),
  ]))
  const scope = workbenchScope(axes, choices)
  const scopedValues = workbenchValues(source?.values ?? {}, scope)
  const visibleScope = workbenchScope(axes, workingChoices)
  const visibleValues = workbenchValues(source?.values ?? {}, visibleScope)
  const visualKey = JSON.stringify({
    visualSlots: workbenchValues(scopedValues, 'visualSlots'),
    layerEdits: workbenchValues(scopedValues, 'layerEdits'),
    contentVisualSlots: workbenchValues(workbenchValues(scopedValues, 'workbenchContent'), 'visualSlots'),
  })
  useEffect(() => {
    if (!sourceId) return
    const controller = new AbortController()
    void fetch('/__lab/draft/preview-module', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ repositoryId, commit, path, exportName, revision, draftId: sourceId, componentId, arrangement, variant, size, state, dark, medium, ...JSON.parse(visualKey) }),
    }).then(async (response) => {
      const result = await response.json() as PreviewEditors
      if (!response.ok || result.error) throw new Error(result.error || 'Could not load the source revision.')
      if (controller.signal.aborted) return
      if (!result.previewModule && !result.frame) throw new Error('Canon cannot render this source snapshot.')
      const requestedChoices = Object.fromEntries([
        ['arrangement', arrangement], ['variant', variant], ['size', size], ['state', state],
      ].filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      setEditors({ ...result, draftId: sourceId, revision, editorKey, workingKey: editorKey, workingChoices: requestedChoices })
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return
      const prior = lastWorking.current
      setEditors((previous) => ({
        ...(prior?.draftId === sourceId ? prior : previous?.draftId === sourceId ? previous : {}),
        draftId: sourceId, revision, editorKey,
        error: cause instanceof Error ? cause.message : 'Could not load the source revision.',
      }))
    })
    return () => controller.abort()
  }, [sourceId, componentId, repositoryId, commit, path, exportName, revision, arrangement, variant, size, state, dark, medium, visualKey, editorKey, previewAttempt])
  const onPreviewReady = useCallback(() => {
    if (activeEditors && !activeEditors.error) {
      lastWorking.current = activeEditors
      if (activeEditors.revision?.startsWith('repair:')) setReadyRepair(activeEditors)
    }
  }, [activeEditors])
  const onPreviewError = useCallback((message: string) => {
    if (!sourceId) return
    const prior = lastWorking.current
    setEditors((previous) => previous?.draftId === sourceId && previous.error === message ? previous : ({
      ...(prior?.draftId === sourceId ? prior : previous),
      draftId: sourceId, revision, editorKey, error: message,
    }))
  }, [sourceId, revision, editorKey])
  const previewProps = Object.assign({}, ...axes.map((axis) =>
    (axis.options.find(({ id }) => id === workingChoices[axis.id]) ?? axis.options.find(({ id }) => id === axis.defaultId))?.props),
    hasOverlayMotion ? { open: overlayOpen } : undefined)
  const toolbarControls = new Set<string>(['preview-state', ...axes.map(({ id }) => id),
    ...axes.flatMap(({ options }) => options.flatMap(({ props }) => Object.keys(props)))])
  const dialControls = source?.controls.filter((control) => isPreviewProperty(control) && !toolbarControls.has(control.id)) ?? []
  const border = activeEditors?.border
  const allLayers = activeEditors?.layers ?? (source ? [{ id: 'root', label: source.manifest.name, source: source.manifest.source, editor: border, visualControls: activeEditors?.visualControls }] : [])
  const renderedBase = localWorkbench?.layers ?? (source ? allLayers : [{ id: 'root', label: specimen.name }])
  const visibleLayers = !hasOverlayMotion && activeEditors?.layers && previewProps.open === false
    ? renderedBase.filter(({ id }) => id === 'menu' || id === 'trigger') : renderedBase
  const [rendered, setRendered] = useState<{ draftId: string; layers: RenderedLayer[] }>()
  const updateRenderedLayers = useCallback((children: RenderedLayer[]) => {
    if (hasOverlayMotion && !overlayOpen) return
    setRendered((current) => current && current.draftId === workbenchId && JSON.stringify(current.layers) === JSON.stringify(children)
      ? current : { draftId: workbenchId, layers: children })
  }, [hasOverlayMotion, overlayOpen, workbenchId])
  const renderedChildren = rendered?.draftId === workbenchId ? rendered.layers : []
  const layers: WorkbenchLayer[] = visibleLayers.flatMap((layer: WorkbenchLayer) => {
    const current = layer.id === 'item' && partProps.item?.variant === 'default' ? { ...layer, editor: undefined } : layer
    const children = renderedChildren.filter(({ id, parentId }) => parentId === layer.id || id.startsWith(`rendered:${layer.id}/`))
    const text = children.filter((child) => child.parentId === layer.id && child.inheritsTypography)
    const typography = layer.visualControls?.filter(({ group }) => group === 'Typography')
    const textColor = current.editor?.colors?.Text
    const labelEditor = textColor && current.editor?.primitives
      ? { choices: [], colors: { Text: textColor }, primitives: current.editor.primitives, themeColors: current.editor.themeColors }
      : undefined
    const label = text.length === 1 && (typography?.length || labelEditor) ? text[0] : undefined
    const icons = children.filter((child) => child.parentId === layer.id && child.isIcon)
    const icon = icons.length === 1 && !icons[0].sourceSlot ? icons[0] : undefined
    const independentIconColor = current.editor?.colors?.Icon
    const iconInheritsText = !independentIconColor && Boolean(textColor)
    const iconColor = independentIconColor ?? textColor
    const iconControls = current.visualControls?.filter(({ group }) => group === 'Icon')
    const iconEditor = icon && iconColor && current.editor?.primitives
      ? { choices: [], colors: { Icon: iconColor }, primitives: current.editor.primitives, themeColors: current.editor.themeColors }
      : undefined
    const parentEditor = current.editor && (labelEditor && label || iconEditor)
      ? { ...current.editor, colors: {
          ...current.editor.colors,
          Text: label && labelEditor || iconEditor && iconInheritsText ? undefined : textColor,
          Icon: iconEditor && !iconInheritsText ? undefined : independentIconColor,
        } }
      : current.editor
    return [
      { ...current, editor: parentEditor, visualControls: current.visualControls?.filter(({ group }) =>
        group !== 'Icon' && (!label || group !== 'Typography')) },
      ...children.map(({ sourceSlot, ...child }) => {
        if (child.id === label?.id) return { ...child, source: layer.source, editor: labelEditor, visualControls: typography }
        if (child.id === icon?.id && (iconEditor || iconControls?.length)) {
          return { ...child, source: layer.source, editor: iconEditor, iconInheritsText, visualControls: iconControls }
        }
        const binding = activeEditors?.slotEditors?.find(({ slot }) => slot === sourceSlot)
        return binding ? { ...child, sourceSlot, source: layer.source, editor: binding.editor, visualControls: binding.controls } : child
      }),
    ]
  })
  const [selectedLayer, setSelectedLayer] = useState<{ draftId: string; path: string[] }>()
  const selectableLayers = activeEditors
    ? layers.filter(({ id, editor, visualControls, axes: layerAxes }) => Boolean(visualControls?.length)
      || (id === connectedRootId && axes.length > 0) || Boolean(layerAxes?.length)
      || hasDialControls(id === 'root' ? dialControls : [], editor))
    : !source && !localWorkbench && (dialPanelCount || rootAxes.length) ? layers.filter(({ id }) => id === 'root') : []
  const selectionPath = selectedLayer?.draftId === workbenchId ? selectedLayer?.path ?? [] : []
  const layer = selectionPath.map((id) => selectableLayers.find((entry) => entry.id === id)).find(Boolean)
    ?? (selectionPath.length ? undefined : selectableLayers.findLast(({ id }) => !id.startsWith('rendered:')) ?? selectableLayers.at(-1))
  function selectLayer(id: string) {
    if (!selectableLayers.some((entry) => entry.id === id)) return
    const path = [id]
    let parent = layers.find((entry) => entry.id === id)?.parentId
    while (parent && !path.includes(parent)) {
      path.push(parent)
      const parentId = parent
      parent = layers.find((entry) => entry.id === parentId)?.parentId
    }
    setOutlineVisible(true)
    setSelectedLayer({ draftId: workbenchId, path })
  }
  const layerId = layer?.id
  useEffect(() => {
    if (!layerId) return
    setSelectedLayer((current) => {
      if (current?.draftId !== workbenchId) return current
      const fallback = current.path.indexOf(layerId)
      return fallback > 0 ? { ...current, path: current.path.slice(fallback) } : current
    })
  }, [layerId, workbenchId])

  // Inner layers can use their ancestors’ preview axes. The nearest declaration wins.
  const configurationOwners = layer?.source && layerId?.startsWith('rendered:')
    ? [layer, ...selectionPath.slice(selectionPath.indexOf(layer.id) + 1).flatMap((id) => {
        const parent = layers.find((entry) => entry.id === id)
        return parent ? [parent] : []
      })]
    : layer ? [layer] : []
  const configurationAxes = new Map<PreviewAxis['id'], { axis: PreviewAxis; ownerId: string }>()
  for (const owner of configurationOwners) {
    for (const axis of owner.id === connectedRootId ? axes : owner.axes ?? []) {
      if (!configurationAxes.has(axis.id)) configurationAxes.set(axis.id, { axis, ownerId: owner.id })
    }
  }
  if (hasOverlayMotion) configurationAxes.set('state', { axis: overlayMotionAxis, ownerId: connectedRootId })
  const toolbarAxes = sourceId
    ? [...configurationAxes.values()].map(({ axis }) => axis)
    : localWorkbench ? localEditor?.axes ?? [] : layerId === 'root' ? rootAxes : []
  const toolbarChoices = sourceId
    ? Object.fromEntries([...configurationAxes.values()].flatMap(({ axis, ownerId }) => {
        const option = axis === overlayMotionAxis ? (overlayOpen ? 'open' : 'closed')
          : (ownerId === connectedRootId ? choices : partOptions(ownerId))[axis.id]
        return option ? [[axis.id, option]] : []
      }))
    : localWorkbench ? localLayerOptions : rootOptions
  function chooseLayerAxis(axis: PreviewAxis['id'], value: string) {
    const ownerId = configurationAxes.get(axis)?.ownerId
    if (!sourceId) {
      chooseLocalAxis(localLayer?.id ?? 'root', axis, value)
    } else if (hasOverlayMotion && axis === 'state') {
      setOverlayMotion({ draftId: sourceId, open: value === 'open' })
    } else if (ownerId === connectedRootId) {
      setConfiguration({ draftId: sourceId, choices: { ...choices, [axis]: value } })
    } else if (ownerId) {
      const key = `${sourceId}:${ownerId}`
      setPartConfiguration((previous) => ({ ...previous, [key]: { ...previous[key], [axis]: value } }))
    }
  }
  type DraftValues = Record<string, unknown>
  type TuneHistory = { past: DraftValues[]; future: DraftValues[] }
  const [tuneHistories, setTuneHistories] = useState<Record<string, TuneHistory>>({})
  const [dialReset, setDialReset] = useState(0)
  const tuneHistoryKey = JSON.stringify([sourceId, revision])
  const tunes = tuneHistories[tuneHistoryKey]
  const updateSourceValues = useCallback((values: DraftValues) => {
    const saved = sourceDraftStore.snapshot().find(({ id }) => id === sourceId)
    if (!saved) return
    const previous = workbenchValues(saved.values, scope)
    const isContent = layerId === 'content' || layer?.parentId === 'content' && layerId?.startsWith('rendered:')
    const slot = layer?.sourceSlot
    const layerEdits = workbenchValues(previous, 'layerEdits')
    const owner = slot ? workbenchValues(layerEdits, slot) : isContent ? workbenchValues(previous, 'workbenchContent') : previous
    const defaults: DraftValues = {
      borderVisible: borderVisibleByDefault(layer?.editor?.original, layer?.editor?.width),
      borderWidth: layer?.editor?.width === undefined ? undefined : String(layer.editor.width),
      borderColor: layer?.editor?.original?.slice('border-'.length),
    }
    const changed = Object.entries(values).some(([id, value]) => {
      if (id === 'visualSlots') {
        const originalSlots = workbenchValues(owner, id)
        return Object.entries(workbenchValues(values, id)).some(([slotId, choice]) =>
          choice !== (originalSlots[slotId] ?? slotId.slice(slotId.indexOf(':') + 1)))
      }
      if (id === 'visualEnabledValues') return Object.entries(workbenchValues(values, id)).some(([slotId, choice]) =>
        choice !== workbenchValues(owner, id)[slotId])
      const control = saved.controls.find((entry) => entry.id === id)
      const original = owner[id] ?? defaults[id] ?? control?.defaultValue
        ?? control?.options?.[0] ?? control?.tokens?.[0]
      if (original === undefined) return value !== 'current' && value !== null && value !== ''
        && (value !== 0 || /^try(?:Border|Background|Text|Icon)Opacity$/.test(id))
      return JSON.stringify(value) !== JSON.stringify(original)
    })
    if (!changed) return
    const merged = { ...owner, ...values }
    if (merged.borderVisible === defaults.borderVisible) delete merged.borderVisible
    if (values.visualSlots) merged.visualSlots = { ...workbenchValues(owner, 'visualSlots'), ...workbenchValues(values, 'visualSlots') }
    if (values.visualEnabledValues) merged.visualEnabledValues = { ...workbenchValues(owner, 'visualEnabledValues'), ...workbenchValues(values, 'visualEnabledValues') }
    const updated = slot ? { ...previous, layerEdits: { ...layerEdits, [slot]: merged } }
      : isContent ? { ...previous, workbenchContent: merged } : merged
    const next = scope ? { ...saved.values, [scope]: updated } : updated
    if (JSON.stringify(next) === JSON.stringify(saved.values)) return
    setTuneHistories((histories) => ({
      ...histories,
      [tuneHistoryKey]: { past: [...(histories[tuneHistoryKey]?.past ?? []), saved.values].slice(-50), future: [] },
    }))
    sourceDraftStore.replaceValues(saved.id, next)
  }, [sourceId, layerId, layer?.parentId, layer?.sourceSlot, layer?.editor?.width, layer?.editor?.original, scope, tuneHistoryKey])

  function stepTune(direction: 'undo' | 'redo') {
    if (!source || !tunes) return
    const previous = direction === 'undo' ? tunes.past.at(-1) : tunes.future.at(-1)
    if (!previous) return
    const current = sourceDraftStore.snapshot().find(({ id }) => id === source.id)?.values
    if (!current) return
    const next = direction === 'undo'
      ? { past: tunes.past.slice(0, -1), future: [...tunes.future, current] }
      : { past: [...tunes.past, current], future: tunes.future.slice(0, -1) }
    setTuneHistories((histories) => ({ ...histories, [tuneHistoryKey]: next }))
    setDialReset((reset) => reset + 1)
    sourceDraftStore.replaceValues(source.id, previous)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
      if (event.target instanceof Element && event.target.closest('[data-preview-configuration], .workbench-panel, [role="menu"], [role="listbox"], [role="dialog"]')) return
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
    undoTune: tunes?.past.length ? () => stepTune('undo') : undefined,
    redoTune: tunes?.future.length ? () => stepTune('redo') : undefined,
    undo: history[cursor] && { label: history[cursor].label, run: () => moveRevision(cursor - 1) },
    redo: history[cursor + 1] && { label: history[cursor + 1].label, run: () => moveRevision(cursor + 1) },
  } : {
    pending: false,
    undo: localRevisions && localCursor > 0 ? { label: localRevisions.label, run: () => moveLocalRevision(localCursor - 1) } : undefined,
    redo: localRevisions && localCursor >= 0 && localCursor < localRevisions.ids.length - 1
      ? { label: localRevisions.label, run: () => moveLocalRevision(localCursor + 1) } : undefined,
  }
  const sourceReview = source ? { draft: source, sourceRevision: revision,
    comparison: activeEditors && !configurationPending && !revisionPending && !activeEditors.error
      ? <SourceReviewComparison key={editorKey} payload={{ repositoryId, commit, path, exportName, draftId: sourceId, componentId,
          arrangement, variant, size, state, dark, medium }}
        draftId={source.id} beforeProps={{ previewProps, partProps, toolbarControls }}
        after={<ConnectedPreview draftId={source.id} border={border} previewModule={activeEditors.previewModule} frame={activeEditors.frame}
          previewProps={previewProps} partProps={partProps} valueScope={visibleScope} toolbarControls={toolbarControls} layers={layers} />} />
      : <p role="status" className="text-sm text-muted-foreground">The current preview is unavailable for comparison.</p>,
  } : undefined
  const localPatch = source ? undefined : localWorkbench?.copyCode?.(localValues)
  const repairScope = JSON.stringify([sourceId, commit, revision, editorKey, source?.revision])

  return (
    <WorkbenchShell specimen={specimen} dark={dark} index={index} count={specimens.length} mode={mode} onMode={setMode}
      history={historyActions} sourceReview={sourceReview}
      copyCode={localPatch ? () => void copyLocalCode(localPatch) : undefined} layersOpen={layersOpen} tuningOpen={tuningOpen} setZoomHost={setZoomHost}
      status={localWorkbench ? copyStatus : undefined}>
      {source && repairDialog?.scope === repairScope && (
        <ControlRepairDialog key={repairScope} evidence={repairDialog.evidence}
          context={{ repositoryId: source.repositoryId, path: source.manifest.source.path, exportName: source.manifest.source.exportName,
            commit: source.designSystemCommit, draftId: source.id, draftRevision: source.revision, componentId: source.manifest.id,
            sourceRevision: revision, choices: { ...choices, dark, medium } }}
          onClose={() => setRepairDialog(undefined)}
          onStage={id => {
            const prior = repairs?.draftId === source.id ? repairs.entries : []
            const retained = prior.filter(entry => history.slice(0, cursor + 1).includes(entry))
            setRepairs({ draftId: source.id, entries: [...retained, { id, label: `Repair ${repairDialog.evidence.property}`, evidence: repairDialog.evidence }] })
            setSelection({ key: `canon.import-history.${source.id}.${id}`, revision: id })
            setRepairDialog(undefined)
          }} />
      )}
      {source && layer && (layer.editor || layer.visualControls?.length || layer.id === 'root' && dialControls.length) &&
        <SourceDialkit controlled steppedBorderWidth={layer.id === 'root' && Boolean(activeEditors?.previewModule)
          && source.manifest.source.path === 'src/components/ui/badge.tsx' && source.manifest.source.exportName === 'Badge'} useHostTokens={Boolean(activeEditors?.previewModule)} key={`${source.id}:${layer.id}:${activeEditors?.workingKey ?? ''}:${dialReset}`}
          draftId={[source.id, layer.id === 'content' || layer.id.startsWith('rendered:') ? layer.id : undefined, visibleScope].filter(Boolean).join('-')}
          name={layer.id === 'content' ? layer.source?.exportName ?? source.manifest.name : source.manifest.name} title={workbenchName(layer.label)}
          controls={layer.id === 'root' ? dialControls : []} border={layer.editor} iconInheritsText={layer.iconInheritsText} visualControls={layer.visualControls} initialValues={layer.sourceSlot ? workbenchValues(workbenchValues(visibleValues, 'layerEdits'), layer.sourceSlot) : layer.id === 'content' || layer.parentId === 'content' && layer.id.startsWith('rendered:') ? workbenchValues(visibleValues, 'workbenchContent') : visibleValues} onChange={configurationPending || activeEditors?.error ? ignorePendingEdit : updateSourceValues} />}
      {localLayer && localEditor && <SourceDialkit key={localEditorKey} draftId={localRevision ? specimen.slug + '-' + localRevision : localEditorKey} name={localLayer.label} initialValues={localValues[localLayer.id]}
        controls={[]} border={localEditor.editor} visualControls={localEditor.properties} onChange={updateLocalValues} />}
      <WorkbenchPanel label="layers" side="left" open={layersOpen} docked={docked} dark={dark} onOpenChange={setLayersOpen}
        heading={<div className="workbench-layer-tabs flex min-w-0 items-center gap-2">
          <Button size="sm" variant="ghost" className="workbench-layer-action" aria-pressed={issuesTab !== workbenchId}
            onClick={() => setIssuesTab(undefined)}>Layers</Button>
          <Button size="sm" variant="ghost" className="workbench-layer-action" aria-pressed={issuesTab === workbenchId}
            onClick={() => setIssuesTab(workbenchId)}>Issues · {issues.length}</Button>
        </div>}>
        <WorkbenchLayers key={workbenchId} showIssues={issuesTab === workbenchId}
          selectableLayers={localWorkbench?.layers ?? selectableLayers} selectedId={localLayer?.id ?? layer?.id}
          onSelect={localWorkbench ? selectLocalLayer : selectLayer} issues={issues}
          onRepair={!configurationPending && !revisionPending ? issue => {
            const evidence = activeEditors?.repairEvidence?.find(entry => entry.slot === issue.target.id)
            if (evidence) setRepairDialog({ scope: repairScope, evidence })
          } : undefined} />
        {issuesTab === workbenchId && activeEditors?.error && <div className="p-4">
          <Button variant="outline" size="sm" onClick={() => setPreviewAttempt((attempt) => attempt + 1)}>Retry preview</Button>
        </div>}
        {issuesTab === workbenchId && source && (
          <details key={`preview-details:${source.id}`} className="group mx-4 mt-auto mb-4 shrink-0 rounded-md bg-muted px-3 py-2 text-sm">
            <summary className="flex cursor-pointer list-none items-center gap-1 font-medium [&::-webkit-details-marker]:hidden">
              <ChevronDownIcon aria-hidden="true" className="shrink-0 -rotate-90 text-muted-foreground group-open:rotate-0" />
              Preview details
            </summary>
            <dl className="mt-2 grid gap-1 text-xs text-muted-foreground">
              {previewDetails?.draftId === source.id && <>
                <dt>Example</dt>
                <dd className="text-foreground">{previewDetails.kind}</dd>
              </>}
              <dt>Source file</dt>
              <dd className="font-mono wrap-anywhere text-foreground">{source.manifest.source.path}</dd>
            </dl>
          </details>
        )}
      </WorkbenchPanel>
      <WorkbenchViewport key={`canvas:${workbenchId}`} zoomHost={zoomHost} onEmptyClick={() => setOutlineVisible(false)}
        overlay={<WorkbenchToolbar axes={toolbarAxes} choices={toolbarChoices} onChoose={chooseLayerAxis} />}
        width={specimen.width}
        height={specimen.height}
        padding={specimen.bleed ? 0 : 48}
        className={cn('rounded-(--radius-shell) shadow-inset', specimen.bleed ? 'bg-background' : 'bg-canvas dot-field')}
      >
        <AnatomyOverlay key={specimen.slug} mode={mode} centered={Boolean(source)}>
          {source ? <ConnectedPreview key={source.id} draftId={source.id} border={border} previewModule={activeEditors?.previewModule} frame={activeEditors?.frame}
            previewProps={previewProps} partProps={partProps} valueScope={visibleScope} toolbarControls={toolbarControls} layer={layer} showOutline={outlineVisible} onSelectLayer={selectLayer} onRenderedLayers={updateRenderedLayers} layers={layers} onPreviewReady={onPreviewReady} onPreviewError={onPreviewError} onPreviewDetails={onPreviewDetails} pending={!activeEditors} unavailable={Boolean(activeEditors?.error && !previewResolved)}
            /> : LocalPreview && localLayer
              ? <LocalPreview layerId={localLayer.id} revision={localRevision} onSelectLayer={selectLocalLayer} onRenderedLayers={updateRenderedLayers} choices={localChoiceSet} values={localValues} />
              : <RenderedLayerBoundary onLayers={updateRenderedLayers}><Component {...rootProps} /></RenderedLayerBoundary>}
        </AnatomyOverlay>
      </WorkbenchViewport>
      <WorkbenchPanel label="controls" side="right" open={tuningOpen} docked={docked} dark={dark} onOpenChange={setTuningOpen}
        heading={<h2 className="min-w-0 truncate text-sm font-medium">{workbenchName(localLayer?.label ?? layer?.label ?? specimen.name)}</h2>}>
        <div className="workbench-tuning min-h-0 flex-1 overflow-y-auto overscroll-contain aria-busy:opacity-50" aria-busy={source ? configurationPending : undefined} inert={source ? configurationPending || Boolean(activeEditors?.error) : undefined}>
          <DialRoot mode="inline" defaultOpen theme={dark ? 'dark' : 'light'} />
          {dialPanelCount === 0 && <p role="status" className="p-4 text-sm text-muted-foreground">
            {source && (revisionPending || configurationPending) ? 'Loading controls…' : 'Select a layer with editable properties.'}
          </p>}
        </div>
      </WorkbenchPanel>
    </WorkbenchShell>
  )
}


function SourceReviewComparison({ payload, draftId, beforeProps, after }: {
  payload: Record<string, unknown>
  draftId: string
  beforeProps: Pick<React.ComponentProps<typeof ConnectedPreview>, 'previewProps' | 'partProps' | 'toolbarControls'>
  after: React.ReactNode
}) {
  const request = JSON.stringify(payload)
  const [before, setBefore] = useState<PreviewEditors>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void fetch('/__lab/draft/preview-module', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: request, signal: controller.signal,
    }).then(async (response) => {
      const result = await response.json() as PreviewEditors
      if (!response.ok || result.error || (!result.previewModule && !result.frame)) throw new Error('Original preview unavailable.')
      if (!controller.signal.aborted) setBefore(result)
    }).catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [request])

  return <div className="grid grid-cols-2 gap-2">
    <section aria-label="Original component" className="flex min-w-0 flex-col gap-2">
      <h3 className="text-sm font-medium">Original</h3>
      <div className="grid min-h-24 min-w-0 place-items-center overflow-auto rounded-md bg-canvas p-2">
        {before ? <ConnectedPreview original draftId={draftId} previewModule={before.previewModule} frame={before.frame} {...beforeProps} />
          : <p role="status" className="text-xs text-muted-foreground">{error ? 'Original preview unavailable.' : 'Loading original…'}</p>}
      </div>
    </section>
    <section aria-label="Edited component" className="flex min-w-0 flex-col gap-2">
      <h3 className="text-sm font-medium">Edited</h3>
      <div className="grid min-h-24 min-w-0 place-items-center overflow-auto rounded-md bg-canvas p-2">{after}</div>
    </section>
  </div>
}
