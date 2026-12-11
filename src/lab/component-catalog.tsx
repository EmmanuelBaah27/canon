import { useEffect, useRef, useState } from 'react'
import type { RepositoryConnection } from '@canon/core'
import type { ComponentChoice } from '@/canon/component-picker'
import { listConnectedComponents, loadComponentPreview, openConnectedComponent } from '@/canon/repository-actions'
import { ExternalPreviewFrame } from '@/canon/external-preview-frame'
import { workbenchName } from '@/canon/workbench-selection'
import { Button } from '@/components/ui/button'
import { LabGridIcon } from '@/components/ui/icons'
import { SourceSearch } from './source-search'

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
    <div inert className="pointer-events-none absolute inset-px overflow-hidden rounded-xl">
      <div ref={region} className="grid h-40 place-items-center overflow-hidden bg-muted/50">
        {preview?.frame ? <ExternalPreviewFrame frame={preview.frame} props={preview.props} frameClassName="h-40" onPreviewError={() => setPreview(null)} />
          : preview !== undefined && <span className="text-xs text-muted-foreground">Preview unavailable</span>}
      </div>
    </div>
  )
}

export function ComponentCatalog({ connection, drafts }: { connection: RepositoryConnection; drafts: ReadonlyMap<string, 'temporary' | 'kept'> }) {
  const [components, setComponents] = useState<ComponentChoice[]>()
  const [query, setQuery] = useState('')
  const [opening, setOpening] = useState<string>()
  const [loadError, setLoadError] = useState('')
  const [openError, setOpenError] = useState('')

  useEffect(() => {
    let current = true
    setComponents(undefined)
    setLoadError('')
    void listConnectedComponents(connection).then(
      (entries) => { if (current) setComponents([...entries].sort((a, b) => a.name.localeCompare(b.name))) },
      (error: Error) => { if (current) setLoadError(error.message) },
    )
    return () => { current = false }
  }, [connection])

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
      {(loadError || openError) && <p role="alert" className="text-xs text-destructive">{loadError || openError}</p>}
      {!components && !loadError && <p role="status" className="text-muted-foreground">Loading components…</p>}
      {components?.length === 0 && <p className="text-muted-foreground">No components found in the approved source files.</p>}
      {components?.length !== 0 && shown?.length === 0 && <p className="text-muted-foreground">No matching components.</p>}
      {shown && shown.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((component) => {
            const status = drafts.get(component.id)
            const action = status === 'kept' ? 'Open kept draft' : status ? 'Open draft' : 'Open'
            const name = workbenchName(component.name)
            return (
              <li key={component.id} className="relative min-w-0">
                <Button
                  variant="ghost"
                  className="h-full min-h-12 w-full justify-start gap-3 rounded-xl border-border bg-card px-4 pt-44 pb-4 text-left active:not-aria-[haspopup]:scale-100 active:bg-accent motion-reduce:transition-none"
                  aria-label={`${action}: ${name}`}
                  aria-busy={opening === component.id}
                  disabled={Boolean(opening)}
                  onClick={() => void open(component)}
                >
                  <LabGridIcon aria-hidden="true" className="size-5 shrink-0 self-start text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{name}</span>
                    <span className="block truncate font-mono text-xs text-muted-foreground" >
                      {opening === component.id ? 'Opening…' : action}
                    </span>
                  </span>
                </Button>
                <CatalogPreview connection={connection} componentId={component.id} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
