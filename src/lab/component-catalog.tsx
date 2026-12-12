import { useEffect, useRef, useState } from 'react'
import { InlineMessage } from '@/components/ui/inline-message'
import type { RepositoryConnection } from '@canon/core'
import type { ComponentChoice } from '@/canon/component-picker'
import { listConnectedComponents, loadComponentPreview, openConnectedComponent } from '@/canon/repository-actions'
import { ExternalPreviewFrame } from '@/canon/external-preview-frame'
import { workbenchName } from '@/canon/workbench-selection'
import { cardGridClass, ComponentCard } from './component-card'
import { SourceSearch } from './source-search'
import { PromotionCandidates } from './promotion-candidates'

function CatalogPreview({ connection, componentId }: { connection: RepositoryConnection; componentId: string }) {
  const region = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof loadComponentPreview>> | null>()
  useEffect(() => {
    const node = region.current
    if (!node) return
    const controller = new AbortController()
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      void loadComponentPreview(connection, componentId, controller.signal).then(
        (result) => { if (!controller.signal.aborted) setPreview(result) },
        () => { if (!controller.signal.aborted) setPreview(null) },
      )
    })
    observer.observe(node)
    return () => { observer.disconnect(); controller.abort() }
  }, [connection, componentId])

  return (
    <div inert ref={region} className="pointer-events-none relative grid h-full place-items-center overflow-hidden">
      {preview?.frame ? <ExternalPreviewFrame frame={preview.frame} props={preview.props} frameClassName="h-40" onPreviewError={() => setPreview(null)} />
        : preview !== undefined && <span className="text-xs text-muted-foreground">Preview unavailable</span>}
    </div>
  )
}

export function ComponentCatalog({ connection, drafts }: { connection: RepositoryConnection; drafts: ReadonlyMap<string, 'temporary' | 'kept'> }) {
  const [components, setComponents] = useState<ComponentChoice[]>()
  const [query, setQuery] = useState('')
  const [opening, setOpening] = useState<string>()
  const [loadError, setLoadError] = useState('')
  const [openError, setOpenError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let current = true
    setComponents(undefined)
    setLoadError('')
    void listConnectedComponents(connection).then(
      (entries) => { if (current) setComponents([...entries].sort((a, b) => a.name.localeCompare(b.name))) },
      (error: Error) => { if (current) setLoadError(error.message) },
    )
    return () => { current = false }
  }, [connection, revision])

  async function open(component: ComponentChoice) {
    setOpening(component.id)
    setOpenError('')
    try {
      await openConnectedComponent(connection, component)
    } catch (error) {
      setOpenError((error as Error).message)
    } finally {
      setOpening(undefined)
    }
  }

  const search = query.trim().toLowerCase()
  const shown = components?.filter(({ name, source }) => `${workbenchName(name)} ${name} ${source.path}`.toLowerCase().includes(search))
  return (
    <section className="flex flex-col gap-4" aria-labelledby="source-components">
      <SourceSearch id="source-components" title="Source components" label="Search components" query={query} onChange={setQuery} />
      {(loadError || openError) && <InlineMessage tone="error">{loadError || openError}</InlineMessage>}
      {!components && !loadError && <InlineMessage>Loading components…</InlineMessage>}
      {components?.length === 0 && <p className="text-muted-foreground">No components found in the approved source files.</p>}
      {components?.length !== 0 && shown?.length === 0 && <p className="text-muted-foreground">No matching components.</p>}
      {shown && shown.length > 0 && (
        <ul className={cardGridClass}>
          {shown.map((component) => {
            const status = drafts.get(component.id)
            const action = status === 'kept' ? 'Open kept draft' : status ? 'Open draft' : 'Open'
            const name = workbenchName(component.name)
            return (
              <li key={component.id}>
                <ComponentCard name={name} label={`${action}: ${name}`}
                  preview={<CatalogPreview connection={connection} componentId={component.id} />}
                  opening={opening === component.id} disabled={Boolean(opening)}
                  onOpen={() => void open(component)}
                />
              </li>
            )
          })}
        </ul>
      )}
      <PromotionCandidates connection={connection} revision={revision} onMerged={() => {
        setQuery('')
        setRevision((value) => value + 1)
      }} />
    </section>
  )
}
