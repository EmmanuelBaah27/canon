import { useEffect, useState } from 'react'
import { InlineMessage } from '@/components/ui/inline-message'
import type { ApprovedDesignSystem, DesignSystemManifest, DesignSystemProposal, RepositoryConnection } from '@canon/core'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ComponentPicker, type ComponentChoice } from './component-picker'
import { RepositorySetup } from './repository-setup'
import { createSourceDraft, sourceDraftStore } from './source-draft'

import type { FramePreview } from './external-preview-frame'

async function post<T>(action: string, body: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/__lab/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })
  const result = await response.json() as T & { error?: string }
  if (!response.ok) throw new Error(result.error ?? 'Repository request failed')
  return result
}

export function readConnectedRepository() {
    if (typeof sessionStorage === 'undefined') return undefined
    try { return JSON.parse(sessionStorage.getItem('canon.connected-repository') ?? 'null') as { connection: RepositoryConnection; components: ComponentChoice[] } | undefined }
    catch { sessionStorage.removeItem('canon.connected-repository'); return undefined }
}

export async function listConnectedComponents(connection: RepositoryConnection) {
  return (await post<{ components: ComponentChoice[] }>('repository/components', { connection })).components
}

export type PromotionProposal = { path: string; code: string; entry?: { path: string; code: string } }

export function listPromotionCandidates(connection: RepositoryConnection, signal: AbortSignal) {
  return post<{ candidates: { id: string; name: string; proposal?: PromotionProposal; uses: { path: string; line: number; column: number }[] }[] }>('repository/promotion-candidates', { connection }, signal)
}

export function approvePromotionCandidate(connection: RepositoryConnection, id: string, proposal: PromotionProposal) {
  return post<{ branch: string }>('repository/approve-promotion', { connection, id, proposal })
}

const componentsChanged = 'canon:connected-components'

export async function mergePromotionCandidate(connection: RepositoryConnection, id: string) {
  await post('repository/merge-promotion', { connection, id })
  // Keep the header picker and the saved session in step with the merged revision.
  const components = await listConnectedComponents(connection)
  const stored = readConnectedRepository()
  if (stored?.connection.id === connection.id) sessionStorage.setItem('canon.connected-repository', JSON.stringify({ ...stored, components }))
  window.dispatchEvent(new CustomEvent(componentsChanged, { detail: { connectionId: connection.id, components } }))
}

export function loadComponentPreview(connection: RepositoryConnection, componentId: string, signal: AbortSignal) {
  return post<{ frame?: FramePreview; props: Record<string, unknown> }>('repository/component-preview', { connection, componentId }, signal)
}

export async function openConnectedComponent(connection: RepositoryConnection, component: ComponentChoice) {
  const existing = sourceDraftStore.snapshot().find((draft) => draft.repositoryId === connection.id && draft.manifest.id === component.id)
  if (existing) {
    location.hash = `#/s/${existing.slug}`
    return
  }
  const result = await post<Parameters<typeof createSourceDraft>[0]>('draft/create', { connection, componentId: component.id })
  const draft = createSourceDraft(result)
  sourceDraftStore.add(draft)
  location.hash = `#/s/${draft.slug}`
}

export function RepositoryActions({ onConnected, showPicker = true }: { onConnected?: (connection: RepositoryConnection) => void; showPicker?: boolean } = {}) {
  const [stored] = useState(readConnectedRepository)
  const [connection, setConnection] = useState<RepositoryConnection | undefined>(stored?.connection)
  const [proposal, setProposal] = useState<DesignSystemProposal>()
  const [components, setComponents] = useState<ComponentChoice[]>(stored?.components ?? [])
  const [path, setPath] = useState(stored?.connection.kind === 'local' ? stored.connection.path : stored?.connection.url ?? '')
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [approved, setApproved] = useState(Boolean(stored))
  const [pendingDraft, setPendingDraft] = useState<ComponentChoice>()
  const [progress, setProgress] = useState('')

  useEffect(() => {
    const update = (event: Event) => {
      const { connectionId, components: next } = (event as CustomEvent<{ connectionId: string; components: ComponentChoice[] }>).detail
      if (connectionId === connection?.id) setComponents(next)
    }
    window.addEventListener(componentsChanged, update)
    return () => window.removeEventListener(componentsChanged, update)
  }, [connection])

  const connect = async (address = path) => {
    setError('')
    setProgress('Reviewing the connected repository…')
    try {
      const input = /^https:\/\//.test(address) ? { kind: 'github' as const, url: address } : { kind: 'local' as const, path: address }
      const result = await post<{ connection: RepositoryConnection }>('repository/connect', input)
      const discovered = await post<{ proposal: DesignSystemProposal }>('repository/discover', { connection: result.connection })
      setConnection(result.connection); setProposal(discovered.proposal)
    } catch (cause) { setError((cause as Error).message) }
    finally { setProgress('') }
  }

  async function openDraft(target: RepositoryConnection, component: ComponentChoice) {
    const result = await post<Parameters<typeof createSourceDraft>[0]>('draft/create', { connection: target, componentId: component.id })
    const draft = createSourceDraft(result)
    sourceDraftStore.add(draft)
    location.hash = `#/s/${draft.slug}`
  }

  const approve = async (manifest: DesignSystemManifest) => {
    if (!connection || !proposal) return
    setError('')
    setProgress('Approving the design system…')
    try {
      await post<{ approved: ApprovedDesignSystem }>('repository/approve', { connection, proposal, manifest })
      const listed = await post<{ components: ComponentChoice[] }>('repository/components', { connection })
      setComponents(listed.components)
      setApproved(true)
      sessionStorage.setItem('canon.connected-repository', JSON.stringify({ connection, components: listed.components }))
      onConnected?.(connection)
      if (pendingDraft) {
        const component = listed.components.find((entry) => entry.name === pendingDraft.name && entry.source.path === pendingDraft.source.path)
        if (!component) throw new Error(`${pendingDraft.name} is no longer available in the approved repository.`)
        setProgress(`Creating ${component.name} draft…`)
        await openDraft(connection, component)
      }
      setPendingDraft(undefined); setProposal(undefined); setOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not finish design system approval.')
    } finally { setProgress('') }
  }

  const select = async (component: ComponentChoice) => {
    if (!connection) return
    try {
      await openDraft(connection, component)
    } catch (cause) {
      if (!(cause instanceof Error) || cause.message !== 'Approve the connected design system before creating a draft') throw cause
      const address = connection.kind === 'local' ? connection.path : connection.url
      sessionStorage.removeItem('canon.connected-repository')
      setPendingDraft(component)
      setApproved(false)
      setPath(address)
      setOpen(true)
      await connect(address)
      return
    }
  }

  return (
    <div className="flex items-center gap-2">
      {connection && approved && <><Badge variant="success">{connection.name} connected</Badge>{showPicker && <ComponentPicker components={components} onSelect={select} />}</>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button size={approved ? 'sm' : 'lg'} className={approved ? undefined : 'h-10 px-4'} variant={approved ? 'ghost' : 'default'}>{approved ? 'Change' : 'Connect design system'}</Button></DialogTrigger>
        <DialogContent>
          {proposal ? <div className="p-5">
            <RepositorySetup proposal={proposal} onApprove={approve} />
            {progress && <InlineMessage size="sm" className="mt-2">{progress}</InlineMessage>}
            {error && <InlineMessage tone="error" size="sm" className="mt-2">{error}</InlineMessage>}
          </div> : (
            <div className="flex flex-col gap-4 p-5">
              <div className="flex flex-col gap-1 pr-8"><DialogTitle>Connect design system</DialogTitle><DialogDescription className="text-sm text-muted-foreground">Use a local repository path or credential-free GitHub URL.</DialogDescription></div>
              <Input value={path} onChange={(event) => setPath(event.target.value)} placeholder="/path/to/repository or https://github.com/…" />
              {progress && <InlineMessage size="sm">{progress}</InlineMessage>}
              {error && <InlineMessage tone="error" size="sm">{error}</InlineMessage>}
              <Button className="self-end" onClick={() => void connect()} disabled={!path.trim() || Boolean(progress)}>Review repository</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
