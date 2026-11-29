import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore, type ComponentType } from 'react'
import { workbenchCameraChange } from '@/lab/workbench-camera'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Trash2Icon } from 'lucide-react'
import { resolveCanonPreviewExample } from '@/design-system/preview-examples'
import { workbenchValues } from './workbench-selection'
import { collectRenderedLayers, type RenderedLayer } from './rendered-layers'
import type { WorkbenchLayer } from './workbench-layers'
import { workspaceInputProps } from './workspace-input'
import { sourceDraftStore } from './source-draft'
import { resolveImportedPreview } from './preview-content'
import { ExternalPreviewFrame, type FramePreview } from './external-preview-frame'
import { borderClass, borderProposalName, borderWidthOverride, primitiveBorderTrial, type BorderEvidence } from './visual-editors'

type Loaded = { key: string; Component?: ComponentType<Record<string, unknown>>; menu?: { Item: PreviewPart; Trigger: PreviewPart; Content: PreviewPart } }
type PreviewPart = ComponentType<Record<string, unknown>>

function LayerHighlight({ element, viewport }: { element: HTMLElement; viewport?: HTMLElement }) {
  const [bounds, setBounds] = useState<{ rect: DOMRect; clip?: DOMRect }>()
  useLayoutEffect(() => {
    const measure = () => setBounds({ rect: element.getBoundingClientRect(), clip: viewport?.getBoundingClientRect() })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    if (viewport) observer.observe(viewport)
    let frame = 0
    const trackCamera = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    window.addEventListener(workbenchCameraChange, trackCamera)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener(workbenchCameraChange, trackCamera)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [element, viewport])
  if (!bounds) return null
  const { rect, clip } = bounds
  return createPortal(
    <div aria-hidden="true" className="pointer-events-none fixed z-50 overflow-hidden"
      style={{ top: clip?.top ?? 0, left: clip?.left ?? 0, width: clip?.width ?? window.innerWidth, height: clip?.height ?? window.innerHeight }}>
      <div className="absolute outline-2 outline-ring outline-offset-2"
        style={{ top: rect.top - (clip?.top ?? 0), left: rect.left - (clip?.left ?? 0), width: rect.width, height: rect.height }} />
    </div>,
    document.body,
  )
}

export function ConnectedPreview({ draftId, border, previewModule, frame, previewProps, valueScope, toolbarControls, layer, layers, onSelectLayer, onRenderedLayers, revisionError, undo, redo, revisionPending }: {
  draftId: string; border?: BorderEvidence; previewModule?: string; frame?: FramePreview; revisionError?: string
  previewProps?: Record<string, string | boolean>
  valueScope?: string
  toolbarControls?: ReadonlySet<string>
  layer?: WorkbenchLayer
  layers?: WorkbenchLayer[]
  onRenderedLayers?: (layers: RenderedLayer[]) => void
  onSelectLayer?: (id: string) => void
  undo?: { label: string; run: () => void }
  redo?: { label: string; run: () => void }
  revisionPending?: boolean
}) {
  const drafts = useSyncExternalStore(sourceDraftStore.subscribe, sourceDraftStore.snapshot, sourceDraftStore.snapshot)
  const draft = drafts.find((item) => item.id === draftId)
  const [loaded, setLoaded] = useState<Loaded & { url?: string }>()
  const [openUsage, setOpenUsage] = useState(false)
  const [highlightedElement, setHighlightedElement] = useState<HTMLElement | null>(null)
  const [viewport, setViewport] = useState<HTMLElement>()
  const [renderedHost, setRenderedHost] = useState<HTMLElement | null>(null)
  const [menuItem, setMenuItem] = useState<HTMLElement | null>(null)
  const itemSelected = layer?.id === 'item'
  const attachMenuItem = useCallback((element: HTMLElement | null) => {
    setMenuItem(element)
    if (itemSelected) setHighlightedElement(element)
  }, [itemSelected])
  const [portalZoom, setPortalZoom] = useState(1)
  const attachViewport = useCallback((element: HTMLDivElement | null) => {
    setViewport(element?.closest<HTMLElement>('[data-workbench-viewport]') ?? undefined)
  }, [])
  useLayoutEffect(() => {
    if (!viewport) return
    const updateZoom = () => setPortalZoom(Number(viewport.dataset.zoom) || 1)
    updateZoom()
    window.addEventListener(workbenchCameraChange, updateZoom)
    return () => window.removeEventListener(workbenchCameraChange, updateZoom)
  }, [viewport])
  const url = previewModule ?? draft?.previewModule
  const exportName = draft?.manifest.source.exportName
  const repositoryId = draft?.repositoryId
  const path = draft?.manifest.source.path
  const commit = draft?.designSystemCommit
  const key = `${draftId}:${commit}:${url}:${exportName}`

  useEffect(() => {
    if (frame || !exportName || !repositoryId) return
    let active = true
    async function load() {
      const moduleUrl = url ?? await fetch('/__lab/draft/preview-module', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ repositoryId, path, commit, exportName }),
      }).then((response) => response.json()).then((result) => result.previewModule as string | undefined)
      if (!moduleUrl) return { key }
      const module = await import(/* @vite-ignore */ moduleUrl)
      const { DropdownMenuItem: Item, DropdownMenuTrigger: Trigger, DropdownMenuContent: Content } = module
      return { key, url: moduleUrl,
        Component: typeof module[exportName!] === 'function' ? module[exportName!] : undefined,
        menu: exportName === 'DropdownMenu' && [Item, Trigger, Content].every((part) => typeof part === 'function')
          ? { Item, Trigger, Content } : undefined }
    }
    void load().then((result) => { if (active) setLoaded(result) }, () => { if (active) setLoaded({ key }) })
    return () => { active = false }
  }, [key, url, exportName, repositoryId, path, commit, frame])

  useLayoutEffect(() => {
    if (!onRenderedLayers || frame) return
    const host = menuItem ?? renderedHost
    if (!host) {
      onRenderedLayers([])
      return
    }
    const publish = () => onRenderedLayers(collectRenderedLayers(
      menuItem ? [menuItem] : Array.from(host.children), menuItem ? 'item' : 'root',
      (element) => getComputedStyle(element).display !== 'none',
    ))
    publish()
    const observer = new MutationObserver(publish)
    observer.observe(host, { subtree: true, childList: true, characterData: true, attributes: true })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    window.addEventListener('resize', publish)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', publish)
    }
  }, [frame, menuItem, renderedHost, onRenderedLayers])

  if (!draft) return null
  const values = workbenchValues(draft.values, valueScope)
  const hasWorkspaceUsage = Boolean(loaded?.key === key && loaded.url && exportName === 'Input')
  const content = resolveImportedPreview(draft.manifest, { ...values, ...previewProps },
    hasWorkspaceUsage && openUsage ? { ...workspaceInputProps, 'aria-label': 'Workspace name' } : undefined)
  const overrides = Object.fromEntries(draft.controls.flatMap((control) =>
    control.section === 'properties' && !toolbarControls?.has(control.id) && Object.hasOwn(values, control.id) ? [[control.id, values[control.id]]] : []))
  const declaredIcon = content.kind === 'Generated example' && draft.manifest.source.path === 'src/components/ui/button.tsx'
    ? resolveCanonPreviewExample('Button', { size: typeof previewProps?.size === 'string' ? previewProps.size : undefined })?.({ saved: false })
    : undefined
  const renderedProps = { ...content.props, ...overrides, ...previewProps,
    ...(declaredIcon ? { children: declaredIcon.children, 'aria-label': declaredIcon.accessibleLabel } : {}) }
  const SourceComponent = loaded?.key === key ? loaded.Component : undefined
  const borderOverride = border?.original ? borderClass(border, values) : undefined
  const properties = ['Border', 'Background', 'Text', 'Icon'] as const
  const available = properties.filter((property) => property === 'Border' ? border?.original : border?.colors?.[property])
  const trial = (property: typeof properties[number]) => border && available.includes(property)
    ? primitiveBorderTrial(border, values[`try${property}Color`])?.value : undefined
  const icon = trial('Icon')
  const menu = loaded?.key === key ? loaded.menu : undefined
  const contentLayer = layers?.find(({ id }) => id === 'content')
  const contentEditor = contentLayer?.editor
  const savedContent = values.workbenchContent
  const contentValues = savedContent && typeof savedContent === 'object' ? savedContent as Record<string, unknown> : {}
  const contentBackground = contentEditor && primitiveBorderTrial(contentEditor, contentValues.tryBackgroundColor)?.value
  const contentProposal = contentValues.backgroundProposal
  const proposedBackground = contentEditor && contentProposal && typeof contentProposal === 'object' && 'primitive' in contentProposal
    ? primitiveBorderTrial(contentEditor, contentProposal.primitive)?.primitive : undefined
  const selectedRef = (id: string) => layer?.id === id ? setHighlightedElement : undefined
  const style = {
    ...(content.props.style && typeof content.props.style === 'object' ? content.props.style : {}),
    borderColor: values.borderVisible === false ? undefined : trial('Border'),
    borderWidth: border ? borderWidthOverride(border, values) : undefined,
    backgroundColor: trial('Background'),
    color: trial('Text'),
    ...(icon ? { '--canon-preview-icon-color': icon } : {}),
  }
  const proposals = available.flatMap((property) => {
    const proposal = values[`${property.toLowerCase()}Proposal`]
    const selected = border && proposal && typeof proposal === 'object' && 'primitive' in proposal
      ? primitiveBorderTrial(border, proposal.primitive) : undefined
    return selected ? [{ property, ...selected }] : []
  })
  return (
    <div ref={attachViewport} data-source-repository={draft.repositoryId} data-source-commit={draft.designSystemCommit} className="flex w-full flex-col items-center gap-4">
      {menu && highlightedElement && <LayerHighlight element={highlightedElement} viewport={viewport} />}
      {frame ? <>
        <ExternalPreviewFrame frame={frame} onRenderedLayers={onRenderedLayers} gestures={Boolean(viewport)} props={{ ...content.props, ...overrides, ...previewProps,
          style: { ...style, borderWidth: values.borderVisible === false && border?.original ? 0 : style.borderWidth } }} />
        <span className="font-mono text-xs text-muted-foreground">{content.kind} · Isolated source component</span>
        {proposals.map(({ property, primitive }) => <p key={property} role="status" className="text-xs text-muted-foreground">Proposed token: {borderProposalName(draft.manifest.name, property)} → {primitive}</p>)}
      </> : SourceComponent ? <>
        <div className={icon ? 'w-64 [&_svg]:text-[color:var(--canon-preview-icon-color)]!' : 'w-64'}>
          {menu ? <SourceComponent open={previewProps?.open !== false} modal={false}>
            <menu.Trigger asChild ref={selectedRef('trigger')} onClick={() => onSelectLayer?.('trigger')}>
              <Button variant="outline">Workspace actions</Button>
            </menu.Trigger>
            <menu.Content ref={selectedRef('content')} align="start" className="w-max" collisionBoundary={viewport} hideWhenDetached={Boolean(viewport)}
              style={{ backgroundColor: contentBackground, zoom: portalZoom }}
              onClick={() => onSelectLayer?.('content')}>
              <menu.Item variant="destructive" style={style}
                ref={attachMenuItem}
                onSelect={(event: Event) => event.preventDefault()}
                onClick={(event: React.MouseEvent) => {
                  event.stopPropagation()
                  onSelectLayer?.('item')
                }}>
                <Trash2Icon aria-hidden="true" style={{ color: icon }} />
                <span className="whitespace-nowrap">Delete workspace</span>
              </menu.Item>
            </menu.Content>
          </SourceComponent> : <div ref={onRenderedLayers ? setRenderedHost : undefined} className="contents">
            <SourceComponent key={content.kind} {...renderedProps} {...(borderOverride ? { className: borderOverride } : {})} style={style} />
          </div>}
        </div>
        {hasWorkspaceUsage && <Button variant="outline" onClick={() => setOpenUsage(!openUsage)}>
          {openUsage ? 'Close workspace form usage' : 'Open workspace form usage'}
        </Button>}
        {!menu && <span className="font-mono text-xs text-muted-foreground">{content.kind} · Source component</span>}
        {proposals.map(({ property, primitive }) => <p key={property} role="status" className="text-xs text-muted-foreground">Proposed token: {borderProposalName(draft.manifest.name, property)} → {primitive}</p>)}
        {contentLayer && proposedBackground &&
          <p role="status" className="text-xs text-muted-foreground">Proposed token: {borderProposalName(contentLayer.source.exportName, 'Background')} → {proposedBackground}</p>}
        {layer?.id === 'content' && typeof contentValues.colorProposalMessage === 'string' && contentValues.colorProposalMessage &&
          <p role="status" className="text-xs text-muted-foreground">{contentValues.colorProposalMessage}</p>}
        {typeof values.colorProposalMessage === 'string' && values.colorProposalMessage &&
          <p role="status" className="text-xs text-muted-foreground">{values.colorProposalMessage}</p>}
      </> : <p role="status">{loaded?.key !== key ? 'Loading source component…' : 'Preview unavailable for this source snapshot.'}</p>}
      {content.conflict && <p role="status">Multiple preview examples matched. Canon used the next available source.</p>}
      {revisionError && <p role="status" className="text-xs text-destructive">{revisionError}</p>}
      {(undo || redo) && <div className="flex gap-2">
        {undo && <Button variant="outline" disabled={revisionPending} onClick={undo.run}>Undo {undo.label}</Button>}
        {redo && <Button variant="outline" disabled={revisionPending} onClick={redo.run}>Redo {redo.label}</Button>}
      </div>}
      {!menu && <span className="font-mono text-xs text-muted-foreground">Source draft · {draft.manifest.source.path}</span>}
    </div>
  )
}
