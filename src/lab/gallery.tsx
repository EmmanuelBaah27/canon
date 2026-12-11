import { hasUnappliedEdits } from '@/canon/draft-review-state'
import { Button } from '@/components/ui/button'
import { ComponentCatalog } from './component-catalog'
import { Tabs } from 'radix-ui'
import { cardGridClass, ComponentCard } from './component-card'
import { useState } from 'react'
import { isDraft, useEverything, type Specimen } from '@/specimens'
import { kindOrder, type Kind } from '@/specimens/kinds'
import { cn } from '@/lib/utils'
import { FitFrame } from './fit-frame'
import { DraftMenu } from './draft-menu'
import { KindMenu, type KindFilter } from './kind-menu'
import { HomeHeader } from './home-header'
import { readConnectedRepository, RepositoryActions } from '@/canon/repository-actions'
import { TasteReviewPrompt } from './taste-review'

const tabClass = 'rounded-none text-muted-foreground data-[state=active]:bg-accent data-[state=active]:text-foreground'

function Tile({ specimen }: { specimen: Specimen }) {
  const { Component } = specimen
  return (
    <ComponentCard name={specimen.name} href={`#/s/${specimen.slug}`} label={`Open ${specimen.name}`}
      unapplied={Boolean(specimen.sourceDraft && hasUnappliedEdits(specimen.sourceDraft))}
      menu={isDraft(specimen) ? <DraftMenu specimen={specimen} /> : undefined}
      preview={<FitFrame
            width={specimen.width}
            height={specimen.height}
            padding={specimen.bleed ? 0 : 24}
            className={cn('pointer-events-none h-full', specimen.bleed ? 'bg-background' : 'bg-canvas dot-field')}
          >
            <Component />
          </FitFrame>}
    />
  )
}

function Group({ title, note, items }: { title: string; note: string; items: Specimen[] }) {
  if (!items.length) return null
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-baseline gap-2 px-2">
        <h2 className="text-[14px] font-medium">{title}</h2>
        <span className="text-[12px] text-muted-foreground tabular">
          {items.length} · {note}
        </span>
      </div>
      <div className={cardGridClass}>
        {items.map((specimen) => (
          <Tile key={specimen.slug} specimen={specimen} />
        ))}
      </div>
    </section>
  )
}

function Empty() {
  return (
    <section className="grid min-h-[480px] place-items-center rounded-[24px] bg-canvas shadow-inset dot-field">
      <div className="flex w-[400px] flex-col gap-4 rounded-[24px] bg-card p-6 shadow-floating">
        <div className="flex flex-col gap-2">
          <h2 className="text-[14px] font-medium">Nothing in the lab yet</h2>
          <p className="text-sm text-muted-foreground">Ask your agent for a component. It scaffolds a draft, builds it, and it shows up here.</p>
        </div>
        <pre className="rounded-[8px] bg-background px-4 py-2 font-mono text-[12px] leading-6 text-muted-foreground shadow-inset">
          <span className="text-foreground">pnpm lab new</span> copy-button
        </pre>
      </div>
    </section>
  )
}

export function Gallery() {
  const everything = useEverything()
  const [connection, setConnection] = useState(() => readConnectedRepository()?.connection)
  const [filter, setFilter] = useState<KindFilter>(() => (sessionStorage.getItem('kind') as KindFilter | null) ?? 'all')
  const counts = Object.fromEntries(kindOrder.map((kind) => [kind, everything.filter((specimen) => specimen.kind === kind).length])) as Record<Kind, number>
  const shown = connection || filter === 'all' ? everything : everything.filter((specimen) => specimen.kind === filter)
  const pending = shown.filter(isDraft)
  const kept = shown.filter((specimen) => !isDraft(specimen))
  const choose = (next: KindFilter) => {
    sessionStorage.setItem('kind', next)
    setFilter(next)
  }

  const draftGallery = everything.length ? (
    <>
      <Group title="Drafts" note="in the lab" items={pending} />
      <Group title="Kept" note="in the lab" items={kept} />
    </>
  ) : <Empty />

  return (
    <div className="min-h-dvh">
      <HomeHeader page="components" connected={Boolean(connection)} actions={<RepositoryActions onConnected={setConnection} />}>
        {!connection && <KindMenu value={filter} counts={counts} onChange={choose} />}
      </HomeHeader>
      <main className="flex w-full flex-col gap-12 px-8">
        <TasteReviewPrompt />
        {connection ? (
          <Tabs.Root key={connection.id} defaultValue="source" className="flex flex-col gap-4">
            <Tabs.List aria-label="Component views" className="flex gap-2">
              <Tabs.Trigger asChild value="source"><Button variant="ghost" className={tabClass}>Source</Button></Tabs.Trigger>
              <Tabs.Trigger asChild value="drafts"><Button variant="ghost" className={tabClass}>Drafts</Button></Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="source" forceMount className="data-[state=inactive]:hidden">
              <ComponentCatalog connection={connection} drafts={new Map(everything.flatMap(({ sourceDraft }) =>
                sourceDraft?.repositoryId === connection.id ? [[sourceDraft.manifest.id, sourceDraft.status] as const] : []
              ))} />
            </Tabs.Content>
            <Tabs.Content value="drafts" className="flex flex-col gap-8">
              {draftGallery}
            </Tabs.Content>
          </Tabs.Root>
        ) : draftGallery}
      </main>
    </div>
  )
}
