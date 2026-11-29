import { useEffect, useState, useSyncExternalStore, type ComponentType } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu } from 'radix-ui'
import { Trash2Icon } from 'lucide-react'
import { workspaceInputProps } from './workspace-input'
import { sourceDraftStore } from './source-draft'
import { resolveImportedPreview } from './preview-content'
import { ExternalPreviewFrame, type FramePreview } from './external-preview-frame'
import { borderClass, borderProposalName, borderWidthOverride, primitiveBorderTrial, type BorderEvidence } from './visual-editors'

type Loaded = { key: string; Component?: ComponentType<Record<string, unknown>>; Item?: ComponentType<Record<string, unknown>> }

export function ConnectedPreview({ draftId, border, previewModule, frame, revisionError, undo, redo, revisionPending }: {
  draftId: string; border?: BorderEvidence; previewModule?: string; frame?: FramePreview; revisionError?: string
  undo?: { label: string; run: () => void }
  redo?: { label: string; run: () => void }
  revisionPending?: boolean
}) {
  const drafts = useSyncExternalStore(sourceDraftStore.subscribe, sourceDraftStore.snapshot, sourceDraftStore.snapshot)
  const draft = drafts.find((item) => item.id === draftId)
  const [loaded, setLoaded] = useState<Loaded & { url?: string }>()
  const [openUsage, setOpenUsage] = useState(false)
  const url = previewModule ?? draft?.previewModule
  const exportName = draft?.manifest.source.exportName
  const repositoryId = draft?.repositoryId
  const path = draft?.manifest.source.path
  const commit = draft?.designSystemCommit
  const key = `${draftId}:${commit}:${url}:${exportName}`

  useEffect(() => {
    if (frame || !exportName || !repositoryId) return
    let active = true
    async function load() {
      const moduleUrl = url ?? await fetch('/__lab/draft/preview-module', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ repositoryId, path, commit, exportName }),
      }).then((response) => response.json()).then((result) => result.previewModule as string | undefined)
      if (!moduleUrl) return { key }
      const module = await import(/* @vite-ignore */ moduleUrl)
      return { key, url: moduleUrl,
        Component: typeof module[exportName!] === 'function' ? module[exportName!] : undefined,
        Item: exportName === 'DropdownMenu' && typeof module.DropdownMenuItem === 'function' ? module.DropdownMenuItem : undefined }
    }
    void load().then((result) => { if (active) setLoaded(result) }, () => { if (active) setLoaded({ key }) })
    return () => { active = false }
  }, [key, url, exportName, repositoryId, path, commit, frame])

  if (!draft) return null
  const hasWorkspaceUsage = Boolean(loaded?.key === key && loaded.url && exportName === 'Input')
  const content = resolveImportedPreview(draft.manifest, draft.values,
    hasWorkspaceUsage && openUsage ? { ...workspaceInputProps, 'aria-label': 'Workspace name' } : undefined)
  const overrides = Object.fromEntries(draft.controls.flatMap((control) =>
    control.section === 'properties' && Object.hasOwn(draft.values, control.id) ? [[control.id, draft.values[control.id]]] : []))
  const SourceComponent = loaded?.key === key ? loaded.Component : undefined
  const borderOverride = border?.original ? borderClass(border, draft.values) : undefined
  const properties = ['Border', 'Background', 'Text', 'Icon'] as const
  const available = properties.filter((property) => property === 'Border' ? border?.original : border?.colors?.[property])
  const trial = (property: typeof properties[number]) => border && available.includes(property)
    ? primitiveBorderTrial(border, draft.values[`try${property}Color`])?.value : undefined
  const icon = trial('Icon')
  const MenuItem = loaded?.key === key ? loaded.Item : undefined
  const style = {
    ...(content.props.style && typeof content.props.style === 'object' ? content.props.style : {}),
    borderColor: draft.values.borderVisible === false ? undefined : trial('Border'),
    borderWidth: border ? borderWidthOverride(border, draft.values) : undefined,
    backgroundColor: trial('Background'),
    color: trial('Text'),
    ...(icon ? { '--canon-preview-icon-color': icon } : {}),
  }
  const proposals = available.flatMap((property) => {
    const proposal = draft.values[`${property.toLowerCase()}Proposal`]
    const selected = border && proposal && typeof proposal === 'object' && 'primitive' in proposal
      ? primitiveBorderTrial(border, proposal.primitive) : undefined
    return selected ? [{ property, ...selected }] : []
  })
  return (
    <div data-source-repository={draft.repositoryId} data-source-commit={draft.designSystemCommit} className="flex w-full flex-col items-center gap-4">
      {frame ? <>
        <ExternalPreviewFrame frame={frame} props={{ ...content.props, ...overrides,
          style: { ...style, borderWidth: draft.values.borderVisible === false && border?.original ? 0 : style.borderWidth } }} />
        <span className="font-mono text-xs text-muted-foreground">{content.kind} · Isolated source component</span>
        {proposals.map(({ property, primitive }) => <p key={property} role="status" className="text-xs text-muted-foreground">Proposed token: {borderProposalName(draft.manifest.name, property)} → {primitive}</p>)}
      </> : SourceComponent ? <>
        <div className={icon ? 'w-64 [&_svg]:text-[color:var(--canon-preview-icon-color)]!' : 'w-64'}>
          {MenuItem ? <SourceComponent open modal={false}>
            <DropdownMenu.Trigger asChild><Button variant="outline">Workspace actions</Button></DropdownMenu.Trigger>
            <DropdownMenu.Content className="rounded-md bg-popover p-1 shadow-floating" align="start">
              <MenuItem variant="destructive" style={style}>
                <Trash2Icon aria-hidden="true" />
                Delete workspace
              </MenuItem>
            </DropdownMenu.Content>
          </SourceComponent> : <SourceComponent key={content.kind} {...content.props} {...overrides} {...(borderOverride ? { className: borderOverride } : {})} style={style} />}
        </div>
        {hasWorkspaceUsage && <Button variant="outline" onClick={() => setOpenUsage(!openUsage)}>
          {openUsage ? 'Close workspace form usage' : 'Open workspace form usage'}
        </Button>}
        <span className="font-mono text-xs text-muted-foreground">{MenuItem && content.kind === 'Preview unavailable' ? 'Generated example' : content.kind} · Source component</span>
        {proposals.map(({ property, primitive }) => <p key={property} role="status" className="text-xs text-muted-foreground">Proposed token: {borderProposalName(draft.manifest.name, property)} → {primitive}</p>)}
        {typeof draft.values.colorProposalMessage === 'string' && draft.values.colorProposalMessage &&
          <p role="status" className="text-xs text-muted-foreground">{draft.values.colorProposalMessage}</p>}
      </> : <p role="status">{loaded?.key !== key ? 'Loading source component…' : 'Preview unavailable for this source snapshot.'}</p>}
      {content.conflict && <p role="status">Multiple preview examples matched. Canon used the next available source.</p>}
      {revisionError && <p role="status" className="text-xs text-destructive">{revisionError}</p>}
      {(undo || redo) && <div className="flex gap-2">
        {undo && <Button variant="outline" disabled={revisionPending} onClick={undo.run}>Undo {undo.label}</Button>}
        {redo && <Button variant="outline" disabled={revisionPending} onClick={redo.run}>Redo {redo.label}</Button>}
      </div>}
      <span className="font-mono text-xs text-muted-foreground">Source draft · {draft.manifest.source.path}</span>
    </div>
  )
}
