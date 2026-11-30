export type RenderedLayer = { id: string; label: string; parentId: string; inheritsTypography?: boolean; sourceSlot?: string; isIcon?: boolean }

type LayerNode = { nodeType: number; textContent: string | null }
type LayerElement = {
  localName: string
  getAttribute(name: string): string | null
  hasAttribute(name: string): boolean
  classList: { contains(name: string): boolean }
  childNodes: Iterable<LayerNode>
}

// This function also runs inside the isolated preview document. Keep it self-contained.
export function collectRenderedLayers<T extends LayerElement>(roots: T[], parentId: string, isDisplayed: (node: T) => boolean, onNode?: (id: string, node: LayerNode) => void): RenderedLayer[] {
  const layers: RenderedLayer[] = []
  const counts = new Map<string, number>()
  const labels: Record<string, string> = {
    a: 'Link', button: 'Button', img: 'Image', input: 'Input', hr: 'Separator',
    label: 'Label', svg: 'Icon', select: 'Select', textarea: 'Text field',
  }
  const add = (parent: string, kind: string, label: string, inheritsTypography?: boolean, sourceSlot?: string, isIcon?: boolean) => {
    const key = parent + '/' + encodeURIComponent(kind).slice(0, 80)
    const count = (counts.get(key) ?? 0) + 1
    counts.set(key, count)
    const id = 'rendered:' + (parent.startsWith('rendered:') ? key.slice(9) : key) + ':' + count
    layers.push({ id, label: label.slice(0, 80), parentId: parent, ...(inheritsTypography && { inheritsTypography }), ...(sourceSlot && { sourceSlot }), ...(isIcon && { isIcon }) })
    return id
  }
  const visit = (node: T, parent: string, include: boolean, inheritsTypography: boolean) => {
    if (layers.length >= 100 || node.hasAttribute('hidden') || node.classList.contains('sr-only')) return
    const tag = node.localName
    if (['script', 'style', 'template'].includes(tag) || !isDisplayed(node)) return
    const slot = node.getAttribute('data-slot') ?? node.getAttribute('data-canon-source-slot')
    const role = node.getAttribute('role')
    const label = labels[tag] ?? (node.getAttribute('data-canon-source-label') || slot || role)?.replace(/[-_]+/g, ' ').replace(/^./, (letter) => letter.toUpperCase())
    const id = include && label ? add(parent, slot || role || tag, label, false, slot ?? undefined, tag === 'svg') : parent
    if (include && label || !include) onNode?.(id, node as unknown as LayerNode)
    if (tag === 'svg' || tag === 'img') return
    let textAdded = false
    for (const child of node.childNodes) {
      if (layers.length >= 100) break
      if (child.nodeType === 1) {
        const element = child as unknown as T
        // An explicitly marked preview label or a plain inline wrapper shares the owner's typography.
        const inherits = inheritsTypography && (element.hasAttribute('data-canon-inherited-label')
          || (['span', 'bdi', 'bdo'].includes(element.localName) && !element.getAttribute('class')
            && !element.hasAttribute('style') && !element.hasAttribute('data-slot') && !element.hasAttribute('role')
            && !element.hasAttribute('id')))
        visit(element, id, true, inherits)
      } else if (!textAdded && child.nodeType === 3 && child.textContent?.trim()) {
        const textId = add(id, 'text', tag === 'button' || include && inheritsTypography ? 'Label' : 'Text', inheritsTypography)
        onNode?.(textId, child)
        textAdded = true
      }
    }
  }
  for (const root of roots) visit(root, parentId, roots.length > 1, roots.length === 1)
  return layers
}
