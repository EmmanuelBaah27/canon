import { toast } from 'sonner'
import { ChevronDownIcon, SmallCheckIcon } from '@/components/ui/icons'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { SourceDraft } from './source-draft'
import { workbenchValues } from './workbench-selection'

type Review = {
  id?: string
  applyBlocked?: string
  files: { path: string; diff: string }[]
  semanticTokens?: { name: string; value: string }[]
  colorChoices?: { target: number; name: string; property: string; shade: string; opacity: number; options: { name: string; light?: string; dark?: string }[] }[]
  visualTokenChoices?: { target: number; name: string; id: string; property: string; exactValue: string;
    options: { name: string; utility: string; value: string }[] }[]
}

async function request<T>(action: string, payload: object): Promise<T> {
  const response = await fetch('/__lab/draft/' + action, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Could not finish source approval.')
  return result as T
}

function reviewTargets(draft: SourceDraft) {
  const scopes = [{ choices: {}, values: draft.values }]
  for (const [key] of Object.entries(draft.values)) {
    if (!key.startsWith('workbench-config:')) continue
    try {
      scopes.push({ choices: Object.fromEntries(JSON.parse(key.slice('workbench-config:'.length))),
        values: workbenchValues(draft.values, key) })
    } catch { continue }
  }
  const hasCandidate = (values: Record<string, unknown>) =>
    typeof values.borderVisible === 'boolean' || typeof values.borderWidth === 'string' || typeof values.borderColor === 'string'
    || Object.entries(workbenchValues(values, 'visualSlots')).some(([id, value]) => value !== id.slice(id.indexOf(':') + 1))
    || ['Border', 'Background', 'Text', 'Icon'].some((property) => {
      if (typeof values[`try${property}Opacity`] === 'number') return true
      const shade = values[`try${property}Color`]
      return typeof shade === 'string' && shade !== 'current'
    })
  return scopes.flatMap(({ choices, values }) => {
    const exportName = draft.manifest.source.exportName
    const part = exportName === 'DropdownMenu' ? 'DropdownMenuItem' : exportName
    const inner = Object.keys(workbenchValues(values, 'layerEdits')).flatMap((slot) => {
      const layer = workbenchValues(workbenchValues(values, 'layerEdits'), slot)
      return hasCandidate(layer) ? [{ part, slot, choices, values: layer }] : []
    })
    const content = workbenchValues(values, 'workbenchContent')
    return [
      ...inner,
      ...(hasCandidate(values) ? [{ part, choices, values }] : []),
      ...(exportName === 'DropdownMenu' && hasCandidate(content) ? [{ part: 'DropdownMenuContent', choices, values: content }] : []),
    ]
  })
}

export function SourceApproval({ draft, sourceRevision, comparison }: { draft: SourceDraft; sourceRevision?: string; comparison?: ReactNode }) {
  const fileGroup = useId()
  const [open, setOpen] = useState(false)
  const [review, setReview] = useState<{ result: Review; fingerprint: string }>()
  const [copyStatus, setCopyStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [applied, setApplied] = useState('')
  const [roleChoices, setRoleChoices] = useState<{ base: string; values: Record<string, string> }>()
  const targets = reviewTargets(draft)
  const identity = { draftId: draft.id, draftRevision: draft.revision }
  const base = JSON.stringify([identity, sourceRevision, targets])
  const selectedRoles = roleChoices?.base === base ? roleChoices.values : {}
  const reviewedTargets = targets.map((target, index) => {
    const prefix = index + ':'
    const roles = Object.entries(selectedRoles).filter(([key, value]) => key.startsWith(prefix) && !key.startsWith(prefix + 'visual:') && value)
      .map(([key, value]) => [`use${key.slice(prefix.length)}Semantic`, value])
    const visualTokens = Object.entries(selectedRoles).filter(([key, value]) => key.startsWith(prefix + 'visual:') && value)
      .map(([key, value]) => [`useVisualToken:${key.slice((prefix + 'visual:').length)}`, value])
    return { ...target, values: { ...target.values, ...Object.fromEntries(roles), ...Object.fromEntries(visualTokens) } }
  })
  const fingerprint = JSON.stringify([base, selectedRoles])
  const payload = targets.length || sourceRevision ? JSON.stringify({
    ...identity, componentId: draft.manifest.id, commit: draft.designSystemCommit, targets: reviewedTargets, sourceRevision,
  }) : ''
  const currentReview = review?.fingerprint === fingerprint && fingerprint !== applied ? review.result : undefined
  const hideComparison = Object.entries(selectedRoles).some(([key, value]) => {
    if (!value) return false
    const visual = currentReview?.visualTokenChoices?.find(({ target, id }) => key === `${target}:visual:${id}`)
    if (!visual) return value !== '@shade'
    const option = visual.options.find(({ name }) => name === value)
    return value !== '@exact' && option?.utility !== visual.exactValue
  })

  useEffect(() => {
    if (!payload || fingerprint === applied || busy) return
    let active = true
    setError('')
    try {
      const stored = JSON.parse(sessionStorage.getItem('canon.connected-repository') ?? 'null')
      if (stored?.connection?.id !== draft.repositoryId) {
        setError('Reconnect the design system for this draft before reviewing changes.')
        return
      }
      void request<Review>('review-source', { ...JSON.parse(payload), connection: stored.connection }).then((result) => {
        if (active) setReview({ result, fingerprint })
      }, (cause: Error) => { if (active) setError(cause.message) })
    } catch (cause) { setError((cause as Error).message) }
    return () => { active = false }
  }, [payload, fingerprint, applied, busy, draft.repositoryId])

  async function apply() {
    if (!currentReview?.id || !currentReview.files.length) return
    setBusy(true)
    setError('')
    try {
      await request<{ files: string[] }>('apply-source', {
        ...identity, proposalId: currentReview.id, confirmation: 'Approve and apply',
      })
      setApplied(fingerprint)
      setReview(undefined)
      setOpen(false)
      setCopyStatus('')
      toast.success('Changes applied to shared source.')
    } catch (cause) { setError((cause as Error).message) }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (!copyStatus) return
    const timer = window.setTimeout(() => setCopyStatus(''), 2000)
    return () => window.clearTimeout(timer)
  }, [copyStatus])

  async function copyDiff() {
    if (!currentReview) return
    try {
      const patch = currentReview.files.map(({ path, diff }) => {
        const lines = diff.split('\n').map((line) => /^[+-] /.test(line) ? line[0] + line.slice(2) : line)
        if (lines.at(-1) !== '') lines.push('')
        return [`--- a/${path}`, `+++ b/${path}`, ...lines].join('\n')
      }).join('')
      await navigator.clipboard.writeText(patch)
      setCopyStatus('Copied')
    } catch {
      setCopyStatus('Could not copy the source diff.')
    }
  }

  if (!open && (!payload || fingerprint === applied || (!currentReview?.files.length && !error))) return null
  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next)
      if (!next) setCopyStatus('')
    }}>
      <DialogTrigger asChild><Button size="sm">Review edits</Button></DialogTrigger>
      <DialogContent className="top-1/2 max-h-dvh -translate-y-1/2">
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
          <DialogTitle>Review shared source edits</DialogTitle>
          <DialogDescription className="text-sm">Review the pending source changes across this draft before applying them to the connected checkout.</DialogDescription>
          {busy && <p role="status" className="text-sm text-muted-foreground">Working on the source patch…</p>}
          {(error || currentReview?.applyBlocked) && <p role="alert" className="text-sm text-destructive">{error || currentReview?.applyBlocked}</p>}
          {open && currentReview?.files.length && !hideComparison ? comparison : null}
          {Boolean(currentReview?.colorChoices?.length) && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Existing semantic colors</h3>
              {currentReview?.colorChoices?.map(({ target, name, property, shade, opacity, options }) => {
                const key = `${target}:${property}`
                const selected = selectedRoles[key] ?? ''
                const role = options.find(({ name }) => name === selected)
                return <div key={key} className="flex flex-col gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" aria-label={`${name} ${property} semantic color`}>
                      {name} · {property} · {selected || 'Choose a color role'}
                      <ChevronDownIcon aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuRadioGroup value={selected} onValueChange={(value) => setRoleChoices({ base, values: { ...selectedRoles, [key]: value } })}>
                      <DropdownMenuRadioItem value="">Use the proposed color token</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="@shade">Keep the exact shade</DropdownMenuRadioItem>
                      {options.map(({ name, light, dark }) => <DropdownMenuRadioItem key={name} value={name}>
                        <span>{name}</span>
                        <span className="text-xs text-muted-foreground">{light && `Light ${light}`}{dark && ` · Dark ${dark}`}</span>
                      </DropdownMenuRadioItem>)}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
                <p className="text-xs text-muted-foreground">Tried {shade} · {opacity}% opacity</p>
                {role && <p className="text-xs text-muted-foreground">
                  {role.light && `Light ${role.light}`}{role.dark && ` · Dark ${role.dark}`}
                </p>}
                </div>
              })}
            </section>
          )}
          {Boolean(currentReview?.visualTokenChoices?.length) && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Existing design-system tokens</h3>
              {currentReview?.visualTokenChoices?.map(({ target, name, id, property, exactValue, options }) => {
                const key = `${target}:visual:${id}`
                const selected = selectedRoles[key] ?? '@exact'
                const option = options.find(({ name: token }) => token === selected)
                return <div key={key} className="flex flex-col gap-2">
                  {options.length ? <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" aria-label={`${name} ${property} design-system token`}>
                        {name} · {property} · {option?.name ?? 'Exact value'}
                        <ChevronDownIcon aria-hidden="true" className="size-5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuRadioGroup value={selected} onValueChange={(value) =>
                        setRoleChoices({ base, values: { ...selectedRoles, [key]: value } })}>
                        <DropdownMenuRadioItem value="@exact">Keep the exact value</DropdownMenuRadioItem>
                        {options.map(({ name: token, utility, value }) => <DropdownMenuRadioItem key={token} value={token}>
                          <span>{token}</span>
                          <span className="text-xs text-muted-foreground">{utility} · {value}</span>
                        </DropdownMenuRadioItem>)}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu> : <p className="text-sm">{name} · {property} · Exact value</p>}
                  <p className="text-xs text-muted-foreground">Exact value: {exactValue}</p>
                </div>
              })}
            </section>
          )}
          {Boolean(currentReview?.semanticTokens?.length) && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Proposed semantic tokens</h3>
              <ul className="font-mono text-xs">
                {currentReview?.semanticTokens?.map(({ name, value }) => <li key={name}>{name} → {value}</li>)}
              </ul>
            </section>
          )}
          {Boolean(currentReview?.files.length) && <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Source diff</h3>
            <div className="review-diff-files flex min-w-0 flex-col overflow-hidden rounded-md border border-border/60">
              {currentReview?.files.map(({ path, diff }) => (
                <details key={path} name={fileGroup} className="group min-w-0">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2 py-1 hover:bg-muted [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 font-mono text-xs wrap-anywhere">{path}</span>
                    <ChevronDownIcon aria-hidden="true" className="shrink-0 -rotate-90 text-muted-foreground group-open:rotate-0" />
                  </summary>
                  <pre className="max-h-48 min-w-0 overflow-x-hidden overflow-y-auto review-diff-surface py-2 text-xs whitespace-pre-wrap wrap-anywhere">
                    {diff.split('\n').map((line, index) => {
                      const changed = line.startsWith('+ ') || line.startsWith('- ')
                      const tone = line[0] === '+' ? 'review-diff-added' : 'review-diff-removed text-destructive'
                      return <span key={index} className={changed ? "block" : "block px-2 text-muted-foreground"}>
                        {changed ? <span className={tone + " px-2"}>
                          <span className="review-diff-marker">{line[0]}</span>{line.slice(1)}
                        </span> : line || '\u00a0'}
                      </span>
                    })}
                  </pre>
                </details>
              ))}
            </div>
          </div>}
        </div>
        {Boolean(currentReview?.files.length) && (
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" aria-live="polite" onClick={() => void copyDiff()}>
                {copyStatus === 'Copied' && <SmallCheckIcon aria-hidden="true" data-icon="inline-start" />}
                {copyStatus || 'Copy diff'}
              </Button>
            </div>
            {currentReview?.id &&
              <Button className="ml-auto" disabled={busy} onClick={() => void apply()}>Approve and apply</Button>}
          </footer>
        )}
      </DialogContent>
    </Dialog>
  )
}
