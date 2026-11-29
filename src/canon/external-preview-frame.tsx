import { useEffect, useRef } from 'react'
import { workbenchFramePointer, type FramePointer } from '@/lab/workbench-camera'
import type { RenderedLayer } from './rendered-layers'
import { useTheme } from '@/lab/hooks'

export type FramePreview = { html: string; channel: string }

export function ExternalPreviewFrame({ frame, props, gestures = false, onRenderedLayers }: { frame: FramePreview; props: Record<string, unknown>; gestures?: boolean; onRenderedLayers?: (layers: RenderedLayer[]) => void }) {
  const node = useRef<HTMLIFrameElement>(null)
  const { dark } = useTheme()
  const publish = () => {
    node.current?.contentWindow?.postMessage({ channel: frame.channel, type: 'canon-props', dark, props, gestures, describeLayers: Boolean(onRenderedLayers) }, '*')
  }
  useEffect(publish, [frame.channel, dark, props, gestures, onRenderedLayers])
  useEffect(() => {
    if (!gestures && !onRenderedLayers) return
    const relay = ({ source, data }: MessageEvent) => {
      const iframe = node.current
      if (!iframe || source !== iframe.contentWindow || data?.channel !== frame.channel) return
      if (data.type === 'canon-rendered-layers' && Array.isArray(data.layers)) {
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
  }, [frame.channel, gestures, onRenderedLayers])
  return <iframe ref={node} title="Imported component preview" sandbox="allow-scripts"
    srcDoc={frame.html} onLoad={publish} className="h-24 w-full border-0" />
}
