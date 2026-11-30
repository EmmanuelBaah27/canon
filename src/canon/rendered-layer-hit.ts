/// <reference lib="dom" />
import type { collectRenderedLayers } from './rendered-layers.js'

// Pass the collector explicitly because this function also runs in the preview iframe.
export function hitRenderedLayer(collect: typeof collectRenderedLayers, roots: Element[], parentId: string, event: MouseEvent, onHit?: (node: Node) => void) {
  const target = event.target
  if (!(target instanceof Element) || !roots.some((root) => root.contains(target))) return
  const elements = new Map<Node, string>()
  let textHit: { id: string; node: Node } | undefined
  const { clientX, clientY } = event
  collect(roots, parentId, (node) => getComputedStyle(node).display !== 'none', (id, node) => {
    const domNode = node as Node
    if (domNode.nodeType === Node.TEXT_NODE && domNode.parentElement === target && (event.detail > 0 || event.type === 'pointermove')) {
      const range = document.createRange()
      range.selectNodeContents(domNode)
      if (Array.from(range.getClientRects()).some(({ left, right, top, bottom }) =>
        clientX >= left && clientX <= right && clientY >= top && clientY <= bottom)) textHit = { id, node: domNode }
    } else if (domNode.nodeType === Node.ELEMENT_NODE) elements.set(domNode, id)
  })
  if (textHit) {
    onHit?.(textHit.node)
    return textHit.id
  }
  for (let element: Element | null = target; element; element = element.parentElement) {
    const id = elements.get(element)
    if (id) {
      onHit?.(element)
      return id
    }
  }
  return parentId
}
