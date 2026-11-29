import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { collectRenderedLayers, type RenderedLayer } from './rendered-layers'

export function RenderedLayerBoundary({ children, onLayers, targets }: {
  children: ReactNode
  onLayers: (layers: RenderedLayer[]) => void
  targets?: Readonly<Record<string, string>>
}) {
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = host.current
    if (!node) return
    const publish = () => {
      const displayed = (element: Element) => getComputedStyle(element).display !== 'none'
      if (!targets) {
        onLayers(collectRenderedLayers(Array.from(node.children), 'root', displayed))
        return
      }
      const roots = Object.entries(targets).flatMap(([id, selector]) => {
        const element = node.querySelector(selector)
        return element ? [{ id, element }] : []
      })
      const boundaries = new Set(roots.map(({ element }) => element))
      onLayers(roots.flatMap(({ id, element }) => collectRenderedLayers([element], id,
        (child) => (child === element || !boundaries.has(child)) && displayed(child))))
    }
    publish()
    const observer = new MutationObserver(publish)
    observer.observe(node, { subtree: true, childList: true, characterData: true, attributes: true })
    window.addEventListener('resize', publish)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', publish)
    }
  }, [onLayers, targets])
  return <div ref={host} className="contents">{children}</div>
}
