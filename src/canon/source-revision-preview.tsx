import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties } from 'react'
import { Button } from '@/components/ui/button'
import { SourceDialkit } from './dialkit'
import { borderClass, borderProposalName, borderWidthOverride, primitiveBorderTrial } from './visual-editors'
import { discoverColorEditors } from './visual-source'

export type SourceRevision = {
  id: string
  source: string
  Component: ComponentType<{ className?: string; style?: CSSProperties }>
}

export function SourceRevisionPreview({ draftId, name, revisions, selector, css, primitives, editLabel }: {
  draftId: string
  name: string
  revisions: readonly SourceRevision[]
  selector: string
  css: string
  primitives: Record<string, string>
  editLabel: string
}) {
  const latest = revisions.at(-1)!
  const [selection, setSelection] = useState<{ id: string; head: string }>()
  const selectedIndex = selection?.head === latest.id ? revisions.findIndex(({ id }) => id === selection.id) : -1
  const index = selectedIndex < 0 ? revisions.length - 1 : selectedIndex
  const revision = revisions[index]
  const evidence = useMemo(() => discoverColorEditors(revision.source, css), [revision, css])
  const [verified, setVerified] = useState<{ revision: SourceRevision; border: boolean }>()
  const [values, setValues] = useState<Record<string, unknown>>({})
  const preview = useRef<HTMLDivElement>(null)
  const editors = useMemo(() => verified?.revision === revision && evidence ? {
    ...evidence, original: verified.border ? evidence.original : undefined, primitives,
  } : undefined, [verified, revision, evidence, primitives])
  const border = editors?.original ? editors : undefined
  useEffect(() => {
    const node = preview.current?.querySelector(selector)
    setVerified(node ? { revision, border: Boolean(evidence?.original && parseFloat(getComputedStyle(node).borderTopWidth) > 0) } : undefined)
  }, [evidence, revision, selector])

  const Preview = revision.Component
  const trial = border && values.borderVisible !== false ? primitiveBorderTrial(border, values.tryBorderColor) : undefined
  const background = editors?.colors?.Background && primitiveBorderTrial(editors, values.tryBackgroundColor)
  const text = editors?.colors?.Text && primitiveBorderTrial(editors, values.tryTextColor)
  const proposals = (['Border', 'Background', 'Text'] as const).flatMap((property) => {
    if (!editors || !(property === 'Border' ? border : editors.colors?.[property])) return []
    const proposal = values[`${property.toLowerCase()}Proposal`]
    const selected = proposal && typeof proposal === 'object' && 'primitive' in proposal
      ? primitiveBorderTrial(editors, proposal.primitive) : undefined
    return selected ? [{ property, ...selected }] : []
  })
  const move = (next: number) => {
    setVerified(undefined)
    setValues({})
    setSelection({ id: revisions[next].id, head: latest.id })
  }
  return (
    <div className="grid h-full place-content-center justify-items-center gap-4">
      <div ref={preview}>
        <Preview className={border ? borderClass(border, values) : undefined}
          style={{ borderColor: trial?.value, borderWidth: border ? borderWidthOverride(border, values) : undefined,
            backgroundColor: background ? background.value : undefined, color: text ? text.value : undefined }} />
      </div>
      <div className="flex gap-2">
        {index > 0 && <Button variant="outline" onClick={() => move(index - 1)}>Undo {editLabel}</Button>}
        {index < revisions.length - 1 && <Button variant="outline" onClick={() => move(index + 1)}>Redo {editLabel}</Button>}
      </div>
      {proposals.map(({ property, primitive }) => <p key={property} role="status" className="text-xs text-muted-foreground">Proposed token: {borderProposalName(name, property)} → {primitive}</p>)}
      {editors && <SourceDialkit key={revision.id} draftId={`${draftId}-${revision.id}`} name={name} controls={[]} border={editors} onChange={setValues} />}
    </div>
  )
}
