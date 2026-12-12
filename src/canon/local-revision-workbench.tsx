import type { ComponentType, CSSProperties } from 'react'
import { InlineMessage } from '@/components/ui/inline-message'
import { RenderedLayerBoundary } from './rendered-layer-boundary'
import { borderClass, borderColorOverride, borderProposalName, borderWidthOverride, colorPreview, primitiveBorderTrial } from './visual-editors'
import { discoverColorEditors } from './visual-source'
import type { LocalWorkbenchDefinition } from './local-workbench'

export type SourceRevision = {
  id: string
  source: string
  Component: ComponentType<{ className?: string; style?: CSSProperties }>
}

export function localRevisionWorkbench({ name, revisions, css, primitives, editLabel }: {
  name: string
  revisions: readonly SourceRevision[]
  css: string
  primitives: Record<string, string>
  editLabel: string
}): LocalWorkbenchDefinition {
  const active = (id?: string) => revisions.find((item) => item.id === id) ?? revisions.at(-1)
  const editorFor = (revision?: SourceRevision) => {
    const evidence = revision && discoverColorEditors(revision.source, css)
    return evidence && { ...evidence, primitives }
  }
  return {
    rootId: 'root',
    layers: [{ id: 'root', label: name }],
    revisions: { ids: revisions.map(({ id }) => id), label: editLabel },
    describe(_id, _choices, { revision }) {
      return { axes: [], properties: [], editor: editorFor(active(revision)) }
    },
    Preview({ revision, values, onRenderedLayers }) {
      const selected = active(revision)
      if (!selected) return <InlineMessage size="sm">This draft has no source revision.</InlineMessage>
      const Preview = selected.Component
      const editors = editorFor(selected)
      const draft = values.root ?? {}
      const border = editors?.original ? editors : undefined
      const borderColor = border && borderColorOverride(border, draft)
      const background = editors?.colors?.Background ? colorPreview(editors, draft, 'Background') : undefined
      const text = editors?.colors?.Text ? colorPreview(editors, draft, 'Text') : undefined
      const proposals = (['Border', 'Background', 'Text'] as const).flatMap((property) => {
        if (!editors || !(property === 'Border' ? border : editors.colors?.[property])) return []
        const proposal = draft[property.toLowerCase() + 'Proposal']
        const color = proposal && typeof proposal === 'object' && 'primitive' in proposal
          ? primitiveBorderTrial(editors, proposal.primitive) : undefined
        return color ? [{ property, ...color }] : []
      })
      return (
        <div className="grid h-full place-content-center justify-items-center gap-4">
          <RenderedLayerBoundary onLayers={onRenderedLayers}>
            <Preview className={border ? borderClass(border, draft) : undefined}
            style={{ borderColor, borderWidth: border ? borderWidthOverride(border, draft) : undefined,
              backgroundColor: background, color: text }} />
          </RenderedLayerBoundary>
          {proposals.map(({ property, primitive }) => <InlineMessage key={property} size="sm">Proposed token: {borderProposalName(name, property)} → {primitive}</InlineMessage>)}
        </div>
      )
    },
  }
}
