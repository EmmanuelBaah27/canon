export type RenderedLayer = { id: string; label: string; parentId: string }

type LayerNode = { nodeType: number; textContent: string | null }
type LayerElement = {
  localName: string
  getAttribute(name: string): string | null
  hasAttribute(name: string): boolean
  classList: { contains(name: string): boolean }
  childNodes: Iterable<LayerNode>
}

// This function also runs inside the isolated preview document. Keep it self-contained.
export function collectRenderedLayers<T extends LayerElement>(roots: T[], parentId: string, isDisplayed: (node: T) => boolean): RenderedLayer[] {
  const layers: RenderedLayer[] = []
  const counts = new Map<string, number>()
  const labels: Record<string, string> = {
    a: 'Link', button: 'Button', img: 'Image', input: 'Input', hr: 'Separator',
    label: 'Label', svg: 'Icon', select: 'Select', textarea: 'Text field',
  }
  const add = (parent: string, kind: string, label: string) => {
    const key = parent + '/' + encodeURIComponent(kind).slice(0, 80)
    const count = (counts.get(key) ?? 0) + 1
    counts.set(key, count)
    const id = 'rendered:' + (parent.startsWith('rendered:') ? key.slice(9) : key) + ':' + count
    layers.push({ id, label: label.slice(0, 80), parentId: parent })
    return id
  }
  const visit = (node: T, parent: string, include: boolean) => {
    if (layers.length >= 100 || node.hasAttribute('hidden') || node.classList.contains('sr-only')) return
    const tag = node.localName
    if (['script', 'style', 'template'].includes(tag) || !isDisplayed(node)) return
    const slot = node.getAttribute('data-slot')
    const role = node.getAttribute('role')
    const label = labels[tag] ?? (slot || role)?.replace(/[-_]+/g, ' ').replace(/^./, (letter) => letter.toUpperCase())
    const id = include && label ? add(parent, slot || role || tag, label) : parent
    if (tag === 'svg' || tag === 'img') return
    let textAdded = false
    for (const child of node.childNodes) {
      if (layers.length >= 100) break
      if (child.nodeType === 1) visit(child as unknown as T, id, true)
      else if (!textAdded && child.nodeType === 3 && child.textContent?.trim()) {
        add(id, 'text', tag === 'button' ? 'Label' : 'Text')
        textAdded = true
      }
    }
  }
  for (const root of roots) visit(root, parentId, roots.length > 1)
  return layers
}
