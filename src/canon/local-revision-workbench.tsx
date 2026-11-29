import type { ComponentType, CSSProperties } from 'react'
import { RenderedLayerBoundary } from './rendered-layer-boundary'
import { borderClass, borderProposalName, borderWidthOverride, primitiveBorderTrial } from './visual-editors'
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
      if (!selected) return <p role="status">This draft has no source revision.</p>
      const Preview = selected.Component
      const editors = editorFor(selected)
      const draft = values.root ?? {}
      const border = editors?.original ? editors : undefined
      const trial = border && draft.borderVisible !== false ? primitiveBorderTrial(border, draft.tryBorderColor) : undefined
      const background = editors?.colors?.Background && primitiveBorderTrial(editors, draft.tryBackgroundColor)
      const text = editors?.colors?.Text && primitiveBorderTrial(editors, draft.tryTextColor)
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
            style={{ borderColor: trial?.value, borderWidth: border ? borderWidthOverride(border, draft) : undefined,
              backgroundColor: background ? background.value : undefined, color: text ? text.value : undefined }} />
          </RenderedLayerBoundary>
          {proposals.map(({ property, primitive }) => <p key={property} role="status" className="text-xs text-muted-foreground">Proposed token: {borderProposalName(name, property)} → {primitive}</p>)}
        </div>
      )
    },
  }
}
