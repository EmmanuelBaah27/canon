import { previewBackgroundOpacity } from './visual-source'
import { InlineMessage } from '@/components/ui/inline-message'
import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore, type ComponentType } from 'react'
import { workbenchCameraChange } from '@/lab/workbench-camera'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Trash2Icon } from '@/components/ui/icons'
import { resolveCanonPreviewExample } from '@/design-system/preview-examples'
import { workbenchValues } from './workbench-selection'
import { isPreviewProperty } from './dialkit-model'
import { collectRenderedLayers, type RenderedLayer } from './rendered-layers'
import { hitRenderedLayer } from './rendered-layer-hit'
import type { WorkbenchLayer } from './workbench-layers'
import { workspaceInputProps } from './workspace-input'
import { sourceDraftStore } from './source-draft'
import { resolveImportedPreview } from './preview-content'
import { ExternalPreviewFrame, type FramePreview } from './external-preview-frame'
import { borderClass, borderColorOverride, borderWidthOverride, colorPreview, type BorderEvidence } from './visual-editors'

type Loaded = { key: string; Component?: ComponentType<Record<string, unknown>>; menu?: { Item: PreviewPart; Trigger: PreviewPart; Content: PreviewPart } }
type PreviewPart = ComponentType<Record<string, unknown>>

function LayerHighlight({ node, viewport, hovered }: { node: Node; viewport?: HTMLElement; hovered: boolean }) {
  const [bounds, setBounds] = useState<{ rect: DOMRect; clip?: DOMRect; width: number; height: number }>()
  useLayoutEffect(() => {
    const element = node instanceof Element ? node : node.parentElement
    if (!element) return
    const range = node instanceof Element ? undefined : document.createRange()
    range?.selectNodeContents(node)
    const measure = () => {
      if (!node.isConnected) {
        setBounds(undefined)
        return
      }
      const rect = (range ?? element).getBoundingClientRect()
      const zoom = Number(viewport?.dataset.zoom) || 1
      const box = node instanceof HTMLElement && node.offsetWidth && node.offsetHeight ? node : undefined
      setBounds({
        rect, clip: viewport?.getBoundingClientRect(),
        width: box?.offsetWidth ?? Math.round(rect.width / zoom),
        height: box?.offsetHeight ?? Math.round(rect.height / zoom),
      })
    }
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
  }, [node, viewport])
  if (!bounds) return null
  const { rect, clip, width, height } = bounds
  if (!width || !height) return null
  const left = rect.left - (clip?.left ?? 0)
  const top = rect.top - (clip?.top ?? 0)
  return createPortal(
    <div aria-hidden="true" data-workbench-selection-outline={!hovered ? '' : undefined} className="pointer-events-none fixed z-50 overflow-hidden"
      style={{ top: clip?.top ?? 0, left: clip?.left ?? 0, width: clip?.width ?? window.innerWidth, height: clip?.height ?? window.innerHeight }}>
      <div data-preview-bounds={hovered ? '' : undefined} className={cn('absolute border', hovered ? 'border-signal/50' : 'border-signal')}
        style={{ top, left, width: rect.width, height: rect.height }} />
      <span data-preview-dimensions
        className="absolute mt-1 -translate-x-1/2 whitespace-nowrap bg-signal px-1.5 py-0.5 font-mono text-xs text-signal-foreground"
        style={{ left: left + rect.width / 2, top: top + rect.height }}>
        {width} × {height} px
      </span>
    </div>,
    viewport ?? document.body,
  )
}

export function ConnectedPreview({ draftId, border, previewModule, frame, previewProps, partProps, valueScope, toolbarControls, original = false, layer, showOutline = true, layers, onSelectLayer, onRenderedLayers, onPreviewReady, onPreviewError, onPreviewDetails, pending = false, unavailable = false }: {
  draftId: string; border?: BorderEvidence; previewModule?: string; frame?: FramePreview; pending?: boolean; unavailable?: boolean
  onPreviewReady?: () => void
  onPreviewError?: (message: string) => void
  onPreviewDetails?: (kind: string) => void
  previewProps?: Record<string, string | boolean>
  partProps?: Record<string, Record<string, string | boolean>>
  original?: boolean
  valueScope?: string
  toolbarControls?: ReadonlySet<string>
  layer?: WorkbenchLayer
  showOutline?: boolean
  layers?: WorkbenchLayer[]
  onRenderedLayers?: (layers: RenderedLayer[]) => void
  onSelectLayer?: (id: string) => void
}) {
  const drafts = useSyncExternalStore(sourceDraftStore.subscribe, sourceDraftStore.snapshot, sourceDraftStore.snapshot)
  const draft = drafts.find((item) => item.id === draftId)
  const [loaded, setLoaded] = useState<Loaded & { url?: string }>()
  const [openUsage, setOpenUsage] = useState(false)
  const [highlightedElement, setHighlightedElement] = useState<Element | null>(null)
  const [selectedNode, setSelectedNode] = useState<Node | null>(null)
  const [hoveredNode, setHoveredNode] = useState<Node | null>(null)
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
  const commit = draft?.designSystemCommit
  const key = `${draftId}:${commit}:${url}:${exportName}`

  useEffect(() => {
    if (pending || unavailable || frame || !exportName || !repositoryId) return
    let active = true
    async function load() {
      if (!url) return { key }
      const moduleUrl = url
      const module = await import(/* @vite-ignore */ moduleUrl)
      const { DropdownMenuItem: Item, DropdownMenuTrigger: Trigger, DropdownMenuContent: Content } = module
      return { key, url: moduleUrl,
        Component: typeof module[exportName!] === 'function' ? module[exportName!] : undefined,
        menu: exportName === 'DropdownMenu' && [Item, Trigger, Content].every((part) => typeof part === 'function')
          ? { Item, Trigger, Content } : undefined }
    }
    void load().then((result) => {
      if (!active) return
      if (!result.Component) {
        onPreviewError?.('Canon could not find the component in its source module.')
        return
      }
      setLoaded(result)
    }, () => { if (active) onPreviewError?.('The component module failed to load.') })
    return () => { active = false }
  }, [key, url, exportName, repositoryId, frame, pending, unavailable, onPreviewError])

  useEffect(() => {
    if (loaded?.key === key && loaded.Component) onPreviewReady?.()
  }, [key, loaded, onPreviewReady])

  useLayoutEffect(() => {
    if (!onRenderedLayers || frame) return
    const host = menuItem ?? renderedHost
    if (!host) return
    const publish = () => {
      let selection: Node | null = null
      const rendered = collectRenderedLayers(menuItem ? [menuItem] : Array.from(host.children), menuItem ? 'item' : 'root',
        (element) => getComputedStyle(element).display !== 'none',
        (id, node) => { if (id === layer?.id) selection = node as Node })
      setSelectedNode(selection)
      onRenderedLayers(rendered)
    }
    publish()
    const observer = new MutationObserver(publish)
    observer.observe(host, { subtree: true, childList: true, characterData: true, attributes: true })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    window.addEventListener('resize', publish)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', publish)
    }
  }, [frame, layer?.id, menuItem, renderedHost, onRenderedLayers])

  const values = original ? {} : workbenchValues(draft?.values ?? {}, valueScope)
  const hasWorkspaceUsage = Boolean(loaded?.key === key && loaded.url && exportName === 'Input')
  const content = draft && resolveImportedPreview(draft.manifest, { ...values, ...previewProps },
    hasWorkspaceUsage && openUsage ? { ...workspaceInputProps, 'aria-label': 'Workspace name' } : undefined)
  const previewKind = loaded?.menu ? 'Generated example' : content?.kind
  const hasPreview = Boolean(frame || loaded?.Component)
  useEffect(() => {
    if (hasPreview && previewKind) onPreviewDetails?.(previewKind)
  }, [hasPreview, previewKind, onPreviewDetails])

  if (!draft || !content) return null
  const overrides = Object.fromEntries(draft.controls.flatMap((control) =>
    isPreviewProperty(control) && !toolbarControls?.has(control.id) && Object.hasOwn(values, control.id) ? [[control.id, values[control.id]]] : []))
  const declaredIcon = content.kind === 'Generated example' && draft.manifest.source.path === 'src/components/ui/button.tsx'
    ? resolveCanonPreviewExample('Button', { size: typeof previewProps?.size === 'string' ? previewProps.size : undefined })?.({ saved: false })
    : undefined
  const renderedProps = { ...content.props, ...overrides, ...previewProps,
    ...(declaredIcon ? { children: declaredIcon.children, 'aria-label': declaredIcon.accessibleLabel } : {}) }
  const SourceComponent = loaded?.Component
  const borderOverride = border?.original ? borderClass(border, values) : undefined
  const properties = ['Border', 'Background', 'Text', 'Icon'] as const
  const available = properties.filter((property) => property === 'Border' ? border?.original : border?.colors?.[property])
  const trial = (property: typeof properties[number]) => border && available.includes(property)
    ? colorPreview(border, values, property) : undefined
  const icon = partProps?.item?.variant === 'default' ? undefined : trial('Icon')
  const menu = loaded?.menu
  const needsPreviewWidth = Boolean(menu || exportName === 'Input' || exportName === 'Slider' || exportName === 'Separator')
  const contentLayer = layers?.find(({ id }) => id === 'content')
  const contentEditor = contentLayer?.editor
  const savedContent = values.workbenchContent
  const contentValues = savedContent && typeof savedContent === 'object' ? savedContent as Record<string, unknown> : {}
  const contentBackground = contentEditor && colorPreview(contentEditor, contentValues, 'Background')
  const selectedRef = (id: string) => layer?.id === id ? setHighlightedElement : undefined
  const backgroundTrial = trial('Background')
  const backgroundOpacity = layers?.find(({ id }) => id === 'root')?.visualControls?.find(({ label }) => label === 'Opacity')
  const editedOpacity = backgroundOpacity && workbenchValues(values, 'visualSlots')[backgroundOpacity.id]
  const focusControl = previewProps?.['data-canon-preview-focus'] && layers?.find(({ id }) => id === 'root')
    ?.visualControls?.find(({ label }) => label === 'Focus ring width')
  const focusValue = focusControl && (workbenchValues(values, 'visualSlots')[focusControl.id] ?? focusControl.original)
  const focusWidth = typeof focusValue === 'string' ? /ring-([0-4])$/.exec(focusValue)?.[1] : undefined
  const [focusToken, focusOpacity] = focusControl ? (focusControl.focusColor ?? 'focus-ring').split('/') : []
  const focusColor = focusToken && `var(--color-${focusToken}, var(--${focusToken}${focusToken === 'focus-ring' ? ', var(--color-ring, var(--ring))' : ''}))`
  const focusShadow = focusWidth && focusColor
    ? `0 0 0 ${focusWidth}px ${focusOpacity ? `color-mix(in oklab, ${focusColor} ${focusOpacity}%, transparent)` : focusColor}`
    : undefined
  const style = {
    ...(content.props.style && typeof content.props.style === 'object' ? content.props.style : {}),
    ...(focusShadow ? { boxShadow: focusShadow } : {}),
    borderColor: border?.original ? borderColorOverride(border, values) : undefined,
    borderWidth: border ? borderWidthOverride(border, values) : undefined,
    backgroundColor: backgroundTrial ?? previewBackgroundOpacity(backgroundOpacity, editedOpacity, undefined, !frame),
    color: trial('Text'),
    ...(icon ? { '--canon-preview-icon-color': icon } : {}),
  }
  const outline = hoveredNode?.isConnected ? hoveredNode : showOutline ? selectedNode ?? (menu ? highlightedElement : null) : null
  function hoverLayer(event: React.PointerEvent, roots: Element[], id: string) {
    let hit: Node | null = null
    if (!event.buttons && event.pointerType !== 'touch') {
      hitRenderedLayer(collectRenderedLayers, roots, id, event.nativeEvent, (node) => { hit = node })
    }
    setHoveredNode(hit)
  }
  const componentPreview = SourceComponent && (
    <div data-canon-preview-root onPointerMove={(event) => hoverLayer(event, Array.from(event.currentTarget.children), 'root')}
      onPointerLeave={() => setHoveredNode(null)} ref={onRenderedLayers ? setRenderedHost : undefined} onClick={(event) => {
      const id = hitRenderedLayer(collectRenderedLayers, Array.from(event.currentTarget.children), 'root', event.nativeEvent)
      if (id) onSelectLayer?.(id)
    }} className={exportName === 'Button' ? 'flex justify-center' : 'contents'}>
      <SourceComponent key={content.kind} {...renderedProps} {...(borderOverride ? { className: borderOverride } : {})} style={style} />
    </div>
  )
  return (
    <div ref={attachViewport} data-source-repository={draft.repositoryId} data-source-commit={draft.designSystemCommit}
      className={cn('flex flex-col items-center gap-4', frame || needsPreviewWidth || icon ? 'w-full' : 'mx-auto w-fit', frame && viewport && 'relative h-full')}>
      {!frame && outline && <LayerHighlight node={outline} viewport={viewport} hovered={outline === hoveredNode} />}
      {frame ? <>
        <ExternalPreviewFrame frame={frame} fillHeight={Boolean(viewport)} dimensions={viewport ? 'hover' : undefined} onPreviewReady={onPreviewReady} onPreviewError={onPreviewError} onRenderedLayers={onRenderedLayers} gestures={Boolean(viewport)} onSelectLayer={onSelectLayer} props={{ ...content.props, ...overrides, ...previewProps,
          style: { ...style, borderWidth: values.borderVisible === false && border?.original ? 0 : style.borderWidth } }} />
      </> : SourceComponent ? <>
        {!needsPreviewWidth && !icon ? componentPreview : (
        <div className={icon ? 'w-64 [&_svg]:text-[color:var(--canon-preview-icon-color)]!' : 'w-64'}>
          {menu ? <SourceComponent open={previewProps?.open !== false} modal={false}>
            <menu.Trigger asChild ref={selectedRef('trigger')} onClick={() => onSelectLayer?.('trigger')}>
              <Button variant="outline">Workspace actions</Button>
            </menu.Trigger>
            <menu.Content ref={selectedRef('content')} align="start" className="w-max" collisionBoundary={viewport} hideWhenDetached={Boolean(viewport)}
              style={{ backgroundColor: contentBackground, zoom: portalZoom }}
              onClick={() => onSelectLayer?.('content')}>
              <menu.Item data-canon-layer-dimensions variant="destructive" {...partProps?.item} style={style}
                ref={attachMenuItem}
                onPointerMove={(event: React.PointerEvent) => hoverLayer(event, [event.currentTarget], 'item')}
                onPointerLeave={() => setHoveredNode(null)}
                onSelect={(event: Event) => event.preventDefault()}
                onClick={(event: React.MouseEvent) => {
                  event.stopPropagation()
                  const id = hitRenderedLayer(collectRenderedLayers, [event.currentTarget], 'item', event.nativeEvent)
                  if (id) onSelectLayer?.(id)
                }}>
                <Trash2Icon size={16} aria-hidden="true" ref={selectedRef('rendered:item/svg:1')} style={{ color: icon }} />
                <span data-canon-inherited-label ref={selectedRef('rendered:item/text:1')} className="whitespace-nowrap">Delete workspace</span>
              </menu.Item>
            </menu.Content>
          </SourceComponent> : componentPreview}
        </div>
        )}
        {hasWorkspaceUsage && viewport && <Button variant="outline" onClick={() => setOpenUsage(!openUsage)}>
          {openUsage ? 'Close workspace form usage' : 'Open workspace form usage'}
        </Button>}
      </> : <InlineMessage size="sm">{unavailable ? 'Preview unavailable.' : 'Preparing preview…'}</InlineMessage>}
      {content.conflict && <InlineMessage size="sm">Multiple preview examples matched. Canon used the next available source.</InlineMessage>}
    </div>
  )
}
