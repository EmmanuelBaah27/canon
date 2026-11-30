import { useEffect, useRef, useState } from 'react'
import { workbenchFramePointer, type FramePointer } from '@/lab/workbench-camera'
import type { RenderedLayer } from './rendered-layers'
import { useTheme } from '@/lab/hooks'

export type FramePreview = { html: string; channel: string }

type PreviewFrameProps = {
  frame: FramePreview
  props: Record<string, unknown>
  gestures?: boolean
  onSelectLayer?: (id: string) => void
  onRenderedLayers?: (layers: RenderedLayer[]) => void
  onPreviewReady?: () => void
  onPreviewError?: (message: string) => void
}

export function ExternalPreviewFrame({ frame, ...props }: PreviewFrameProps) {
  const [visible, setVisible] = useState(frame)
  const frames = frame.channel === visible.channel ? [frame] : [visible, frame]
  return (
    <div className="relative w-full">
      {frames.map((entry) => <PreviewFrame key={entry.channel} {...props} frame={entry}
        pending={entry.channel !== visible.channel}
        onPreviewError={entry.channel === frame.channel ? props.onPreviewError : undefined} onReady={() => {
          if (entry.channel === frame.channel) {
            setVisible(entry)
            props.onPreviewReady?.()
          }
        }} />)}
    </div>
  )
}

function PreviewFrame({ frame, props, gestures = false, onSelectLayer, onRenderedLayers, onPreviewError, pending, onReady }: PreviewFrameProps & {
  pending: boolean
  onReady: () => void
}) {
  const node = useRef<HTMLIFrameElement>(null)
  const ready = useRef(false)
  const { dark } = useTheme()
  const publish = () => {
    node.current?.contentWindow?.postMessage({ channel: frame.channel, type: 'canon-props', dark, props, gestures: gestures && !pending, describeLayers: Boolean(onRenderedLayers) || pending }, '*')
  }
  useEffect(publish, [frame.channel, dark, props, gestures, onRenderedLayers, pending])
  useEffect(() => {
    if (!gestures && !onRenderedLayers && !pending) return
    const relay = ({ source, data }: MessageEvent) => {
      const iframe = node.current
      if (!iframe || source !== iframe.contentWindow || data?.channel !== frame.channel) return
      if (data.type === 'canon-preview-error') {
        onPreviewError?.('The imported component failed to render.')
        return
      }
      if (data.type === 'canon-select-layer') {
        if (!pending && typeof data.id === 'string' && (data.id === 'root' || data.id.startsWith('rendered:root/'))) onSelectLayer?.(data.id)
        return
      }
      if (data.type === 'canon-rendered-layers' && Array.isArray(data.layers)) {
        if (!ready.current && data.rendered === true) {
          ready.current = true
          onReady()
        }
        if (pending) return
        onRenderedLayers?.(data.layers.slice(0, 100).filter((layer: unknown): layer is RenderedLayer => {
          if (!layer || typeof layer !== 'object') return false
          const { id, label, parentId } = layer as Partial<RenderedLayer>
          return typeof id === 'string' && id.startsWith('rendered:root/') && typeof label === 'string' && label.length <= 80
            && typeof parentId === 'string' && (parentId === 'root' || parentId.startsWith('rendered:root/'))
        }))
        return
      }
      if (!gestures || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return
      const rect = iframe.getBoundingClientRect()
      const x = rect.left + data.x * rect.width / Math.max(1, iframe.clientWidth)
      const y = rect.top + data.y * rect.height / Math.max(1, iframe.clientHeight)
      if (data.type === 'canon-camera-wheel' && Number.isFinite(data.dx) && Number.isFinite(data.dy)) {
        iframe.dispatchEvent(new WheelEvent('wheel', {
          bubbles: true, cancelable: true, clientX: x, clientY: y, deltaX: data.dx, deltaY: data.dy,
          deltaMode: data.mode === 1 || data.mode === 2 ? data.mode : 0, ctrlKey: data.zoom === true,
        }))
      }
      if (data.type === 'canon-camera-pointer' && Number.isSafeInteger(data.id) && data.id > 0
        && (data.phase === 'start' || data.phase === 'move' || data.phase === 'stop')) {
        iframe.dispatchEvent(new CustomEvent<FramePointer>(workbenchFramePointer, {
          bubbles: true, detail: { id: -data.id, phase: data.phase, x, y },
        }))
      }
    }
    window.addEventListener('message', relay)
    return () => window.removeEventListener('message', relay)
  }, [frame.channel, gestures, onSelectLayer, onRenderedLayers, onPreviewError, pending, onReady])
  return <iframe ref={node} title={pending ? 'Loading imported component' : 'Imported component preview'} sandbox="allow-scripts"
    aria-hidden={pending || undefined} tabIndex={pending ? -1 : undefined} srcDoc={frame.html} onLoad={publish}
    className={pending ? 'pointer-events-none invisible absolute inset-0 h-24 w-full border-0' : 'block h-24 w-full border-0'} />
}
