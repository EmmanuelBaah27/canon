import type { ServerResponse } from 'node:http'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import type { Plugin } from 'vite'
import type {
  ApprovedDesignSystem,
  DesignSystemManifest,
  DesignSystemProposal,
  RepositoryConnection,
} from '../packages/core/src/schemas.ts'
import { keep, toss } from '../scripts/verdict.mjs'
import { markTasteReviewed, tasteReviewStatus } from '../scripts/taste-review.mjs'
import type { PreviewAxis } from '../packages/runtime/src/preview-axis.ts'
import { discoverColorEditors } from '../src/canon/visual-source.ts'
import { applyImportHistory, importHistory, type ImportedRevision } from '../src/canon/import-revision-history.ts'
import { checkoutCommit, pinnedText, planDraftSourceEdits, previewVisualDraft, sourceApprovals } from './source-approval.ts'
import { externalPreview, type ExternalSource } from './external-preview.ts'

function deriveBorderEditor(source: string, css: string, exportName: string, config: Parameters<typeof discoverColorEditors>[2]) {
  const editors = discoverColorEditors(source, css, config)
  const icon = exportName === 'DropdownMenu'
    ? /data-\[variant=destructive\]:\*:\[svg\]:text-([\w-]+)/.exec(source)?.[1]
    : /\[&_svg\]:text-([\w-]+)/.exec(source)?.[1]
  const iconToken = icon && new RegExp(`--color-${icon}\\s*:`).test(css) ? icon : undefined
  if (exportName === 'DropdownMenu') return iconToken ? { choices: [], colors: { Icon: iconToken } } : undefined
  if (editors || iconToken) return { ...editors, choices: editors?.choices ?? [], colors: { ...editors?.colors, Icon: iconToken } }
}

const localPreviewExports = new Map([
  ['src/components/ui/input.tsx', 'Input'],
  ['src/components/ui/button.tsx', 'Button'],
  ['src/components/ui/dropdown-menu.tsx', 'DropdownMenu'],
  ['src/components/ui/badge.tsx', 'Badge'],
  ['src/components/ui/kbd.tsx', 'Kbd'],
  ['src/components/ui/separator.tsx', 'Separator'],
  ['src/components/ui/slider.tsx', 'Slider'],
  ['src/components/ui/switch.tsx', 'Switch'],
  ['src/components/ui/toggle.tsx', 'Toggle'],
])

function importedRevisionSource(root: string, path: string, commit: string, revision?: string | null, draftId?: string) {
  const source = execFileSync('git', ['show', `${commit}:${path}`], { cwd: root, encoding: 'utf8' })
  if (!revision) return source
  const edits = JSON.parse(readFileSync(root + '/src/canon/import-revisions.json', 'utf8')) as ImportedRevision[]
  return applyImportHistory(source, importHistory(edits, { path, exportName: localPreviewExports.get(path), commit, draftId }), revision)
}

function pinnedLocalPreview(root: string, commit: string) {
  if (!/^[\da-f]{40}$/.test(commit)) return false
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', commit, 'HEAD'], { cwd: root, stdio: 'ignore' })
    return ['src/lib/utils.ts', 'src/index.css', 'package.json', 'pnpm-lock.yaml'].every((path) => {
      const pinned = execFileSync('git', ['show', `${commit}:${path}`], { cwd: root, encoding: 'utf8' })
      const current = readFileSync(root + '/' + path, 'utf8')
      const comparable = (css: string) => css
        .replace(/^  --visual-(?:border-colors|component-color-prefixes):[^;\n]*;\n/gm, '')
        .replace(/^@source inline\("hover:bg-primary\/\{85,95\} md:text-\{xs,base\}"\);\n/m, '')
      return path === 'src/index.css' ? comparable(pinned) === comparable(current) : pinned === current
    })
  } catch { return false }
}

interface RepositoryApi {
  connectRepository: (
    input: { kind: 'local'; path: string } | { kind: 'github'; url: string },
    options: { projectRoot: string },
  ) => Promise<RepositoryConnection>
  discoverDesignSystem: (connection: RepositoryConnection) => Promise<DesignSystemProposal>
  approveDesignSystemProposal: (input: {
    connection: RepositoryConnection
    proposal: DesignSystemProposal
    manifest: DesignSystemManifest
  }) => Promise<ApprovedDesignSystem>
  discoverComponents: (connection: RepositoryConnection, componentRoots?: readonly string[]) => Promise<Array<{ id: string; name: string; source: { path: string } }>>
  buildComponentManifest: (componentId: string) => Promise<import('../packages/core/src/schemas.ts').ComponentManifest>
  getApprovedDesignSystem: (repositoryId: string) => ApprovedDesignSystem | undefined
  readComponentEvidence: (connection: RepositoryConnection, componentId: string) => Promise<Record<string, string>>
}

interface RuntimeApi {
  componentBodyRange: (source: string, exportName: string) => { start: number; end: number } | undefined
  extractPreviewAxes: (source: string, exportName: string) => PreviewAxis[]
  extractPublicProperties: (source: string, exportName: string) => unknown[]
  deriveControls: (manifest: import('../packages/core/src/schemas.ts').ComponentManifest, properties?: readonly unknown[]) => { controls: unknown[]; issues: import('../packages/core/src/schemas.ts').Issue[] }
  validateDesignContract: (input: Record<string, unknown>) => import('../packages/core/src/schemas.ts').DesignFinding[]
  findingToIssue: (finding: import('../packages/core/src/schemas.ts').DesignFinding) => import('../packages/core/src/schemas.ts').Issue
}

const send = (res: ServerResponse, status: number, body: object) => {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(body))
}

export function labApi(root: string): Plugin {
  const approvals = sourceApprovals()
  const localId = createHash('sha256').update(`local:${root}`).digest('hex').slice(0, 24)
  function matchesCheckout(repositoryId: unknown) {
    if (repositoryId === localId) return true
    let origin: string
    try {
      origin = execFileSync('git', ['config', '--local', '--get', 'remote.origin.url'], {
        cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      }).trim().toLowerCase()
    } catch { return false }
    const address = /^https:\/\/github\.com\/([a-z0-9_-]+\/[a-z0-9_.-]+?)(?:\.git)?\/?$/.exec(origin)
    if (!address) return false
    const originId = createHash('sha256').update(`github:https://github.com/${address[1]}.git`).digest('hex').slice(0, 24)
    return repositoryId === originId
  }
  function hasLocalPreview(repositoryId: unknown, path: unknown, exportName: unknown, commit: unknown): boolean {
    return typeof path === 'string' && typeof commit === 'string' && localPreviewExports.has(path)
      && localPreviewExports.get(path) === exportName && matchesCheckout(repositoryId) && pinnedLocalPreview(root, commit)
  }
  const draftModules = new Map<string, string>()
  const external = new Map<string, ExternalSource>()
  const bundles = new Map<string, ReturnType<typeof externalPreview>>()
  const snapshotKey = (...parts: unknown[]) => JSON.stringify(parts)
  return {
    name: 'lab-api',
    apply: 'serve',
    load(id) {
      const [file, query] = id.split('?')
      const params = new URLSearchParams(query)
      const commit = params.get('canon-source')
      if (!commit) return
      const path = file.slice(root.length + 1)
      if (!file.startsWith(root + '/') || !localPreviewExports.has(path) || !pinnedLocalPreview(root, commit)) {
        this.error('The pinned local component is not available for preview.')
      }
      const visual = params.get('canon-visual')
      if (visual) {
        const source = draftModules.get(snapshotKey(commit, path, visual))
        if (source === undefined) this.error('The editable preview expired. Reload the draft.')
        return source
      }
      return importedRevisionSource(root, path, commit, params.get('canon-revision'), params.get('canon-draft') ?? undefined)
    },
    configureServer(server) {
      server.middlewares.use('/__lab', async (req, res) => {
        const action = req.url?.replace(/^\//, '').split('?')[0]
        try {
          if (req.method === 'GET' && action === 'taste-review') return send(res, 200, tasteReviewStatus(root))
          if (req.method !== 'POST') return send(res, 405, { error: 'POST only' })
          if (action === 'mark-taste-reviewed') return send(res, 200, markTasteReviewed(root))
          let body = ''
          for await (const chunk of req) body += chunk
          const payload = JSON.parse(body || '{}') as Record<string, unknown>
          if (action === 'workbench/root-axes') {
            const { slug, exportName } = payload
            if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
              || typeof exportName !== 'string' || !/^[$A-Z_a-z][$\w]*$/.test(exportName)) {
              return send(res, 400, { error: 'Expected a local specimen export.' })
            }
            const entry = ['drafts', 'specimens'].map((folder) => `${root}/src/${folder}/${slug}/${slug}.tsx`)
              .find((file) => existsSync(file) && realpathSync(file) === file)
            const runtime = await server.ssrLoadModule('/packages/runtime/src/index.ts') as RuntimeApi
            return send(res, 200, { axes: entry ? runtime.extractPreviewAxes(readFileSync(entry, 'utf8'), exportName) : [] })
          }
          if (action === 'draft/review-source' || action === 'draft/apply-source') {
            const host = req.headers.host ?? ''
            if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host) || req.headers.origin !== `http://${host}`) {
              return send(res, 403, { error: 'Source approval is only available in the local Canon browser.' })
            }
            const { draftId, draftRevision } = payload
            if (typeof draftId !== 'string' || typeof draftRevision !== 'number' || !Number.isSafeInteger(draftRevision)) {
              return send(res, 400, { error: 'A current draft revision is required.' })
            }
            if (action === 'draft/apply-source') {
              if (payload.confirmation !== 'Approve and apply') return send(res, 400, { error: 'Approve the reviewed source changes first.' })
              return send(res, 200, { files: approvals.apply(payload.proposalId, draftId, draftRevision) })
            }
            const repository = await server.ssrLoadModule('/packages/repository/src/index.ts') as RepositoryApi
            const connection = payload.connection as RepositoryConnection
            const commit = payload.commit
            const componentId = payload.componentId
            const approved = connection && repository.getApprovedDesignSystem(connection.id)
            if (typeof componentId !== 'string' || typeof commit !== 'string' || !approved || approved.sourceCommit !== commit) {
              return send(res, 409, { error: 'Reconnect and approve the design system at this draft’s commit before reviewing changes.' })
            }
            const manifest = await repository.buildComponentManifest(componentId)
            if (manifest.repositoryId !== connection.id || manifest.source.commit !== commit || !draftId.startsWith(componentId + '-')) {
              return send(res, 409, { error: 'The draft does not match the approved source.' })
            }
            const { getRepositorySource } = await server.ssrLoadModule('/packages/repository/src/connect.ts') as {
              getRepositorySource: (connection: RepositoryConnection) => Promise<{ root: string; commit: string }>
            }
            const attached = await getRepositorySource(connection)
            if (attached.commit !== commit || checkoutCommit(attached.root) !== commit) {
              return send(res, 409, { error: 'Reconnect to the current source before reviewing changes.' })
            }
            const destination = connection.kind === 'local' ? attached.root : matchesCheckout(connection.id) ? root : undefined
            if (!destination) return send(res, 409, { error: 'Connect a writable local checkout of this repository to apply the patch.' })
            const { path, exportName } = manifest.source
            const source = pinnedText(destination, commit, path)
            const revisions = JSON.parse(readFileSync(root + '/src/canon/import-revisions.json', 'utf8')) as ImportedRevision[]
            const revision = payload.sourceRevision
            const editedSource = typeof revision === 'string'
              ? applyImportHistory(source, importHistory(revisions, { repositoryId: connection.id, path, exportName, commit, draftId }), revision)
              : source
            const runtime = await server.ssrLoadModule('/packages/runtime/src/index.ts') as RuntimeApi
            // Older draft clients send one target. The workbench sends all reviewable targets together.
            const requested = Array.isArray(payload.targets) ? payload.targets : [payload]
            const targets = requested.map(({ part, choices, values }) => {
              if (typeof part !== 'string' || (part !== exportName && !(exportName === 'DropdownMenu'
                && ['DropdownMenuContent', 'DropdownMenuItem'].includes(part)))) {
                throw new Error('The edit does not match a source-owned layer.')
              }
              const range = runtime.componentBodyRange(editedSource, part)
              if (!range) throw new Error('Canon cannot locate this source definition.')
              const axes = runtime.extractPreviewAxes(editedSource, part)
              const selected = (id: PreviewAxis['id']) => {
                const axis = axes.find((entry) => entry.id === id)
                return axis?.options.find((option) => option.id === choices?.[id])?.id ?? axis?.defaultId
              }
              return { range, name: part, values: values && typeof values === 'object' ? values : {},
                configuration: { variant: selected('variant'), size: selected('size'), state: selected('state') } }
            })
            const changes = planDraftSourceEdits({
              root: destination, commit, path, source, editedSource, tokenPaths: approved.manifest.tokens,
            }, targets)
            return send(res, 200, changes.length ? approvals.prepare(destination, draftId, draftRevision, changes) : { files: [] })
          }
          if (action === 'draft/preview-module') {
            const { extractPreviewAxes, componentBodyRange } = await server.ssrLoadModule('/packages/runtime/src/index.ts') as RuntimeApi
            const { repositoryId, commit, path, exportName, revision, draftId } = payload
            const previewConfig = (axes: PreviewAxis[]) => {
              const selected = (id: PreviewAxis['id']) => {
                const axis = axes.find((entry) => entry.id === id)
                return axis?.options.find((option) => option.id === payload[id])?.id ?? axis?.defaultId
              }
              return { variant: selected('variant'), size: selected('size'), state: selected('state'), dark: payload.dark === true, medium: payload.medium === true }
            }
            const snapshot = external.get(snapshotKey(repositoryId, commit, path, exportName))
            if (snapshot) {
              const base = snapshot.sources[snapshot.path]
              const edits = JSON.parse(readFileSync(root + '/src/canon/import-revisions.json', 'utf8')) as ImportedRevision[]
              const next = typeof revision === 'string' ? applyImportHistory(base, importHistory(edits, {
                repositoryId: String(repositoryId), path: snapshot.path, exportName: snapshot.exportName,
                commit: snapshot.commit, draftId: typeof draftId === 'string' ? draftId : undefined,
              }), revision) : base
              const axes = extractPreviewAxes(next, snapshot.exportName)
              const theme = snapshot.tokens.filter((file) => file.endsWith('.css')).map((file) => pinnedText(snapshot.root, snapshot.commit, file)).join('\n')
              const config = previewConfig(axes)
              const visual = previewVisualDraft(next, theme, config, payload.visualSlots, componentBodyRange(next, snapshot.exportName))
              const key = snapshotKey(repositoryId, commit, path, exportName, visual.source)
              let bundle = bundles.get(key)
              if (!bundle) {
                bundle = externalPreview(snapshot, visual.source)
                bundles.set(key, bundle)
              }
              try {
                const { borderFor, ...frame } = await bundle
                return send(res, 200, { frame, border: borderFor(config), axes, visualControls: visual.controls })
              } catch (error) {
                bundles.delete(key)
                throw error
              }
            }
            if (typeof path !== 'string' || typeof commit !== 'string' || !hasLocalPreview(repositoryId, path, exportName, commit)) {
              return send(res, 200, {})
            }
            const edit = typeof revision === 'string' ? revision : undefined
            const targetDraftId = typeof draftId === 'string' ? draftId : undefined
            const source = importedRevisionSource(root, path, commit, edit, targetDraftId)
            const css = readFileSync(root + '/src/index.css', 'utf8')
            const axes = extractPreviewAxes(source, exportName as string)
            const border = deriveBorderEditor(source, css, exportName as string, previewConfig(axes))
            const primitives = border && css.includes('@import "tailwindcss"')
              ? Object.fromEntries([...readFileSync(root + '/node_modules/tailwindcss/theme.css', 'utf8')
                .matchAll(/--color-([a-z]+-\d+|black|white):\s*(oklch\([^;]+\)|#[\da-f]+);/g)].map((match) => [match[1], match[2]]))
              : undefined
            const query = new URLSearchParams({ 'canon-source': commit })
            const visual = previewVisualDraft(source, css, previewConfig(axes), payload.visualSlots, componentBodyRange(source, exportName as string))
            if (visual.source !== source) {
              const version = createHash('sha256').update(visual.source).digest('hex')
              draftModules.set(snapshotKey(commit, path, version), visual.source)
              if (draftModules.size > 100) {
                const oldest = draftModules.keys().next().value
                if (oldest) draftModules.delete(oldest)
              }
              query.set('canon-visual', version)
            }
            if (edit) {
              query.set('canon-revision', edit)
              if (targetDraftId) query.set('canon-draft', targetDraftId)
            }
            const menuContent = exportName === 'DropdownMenu'
              ? /function DropdownMenuContent\([\s\S]*?(?=\nfunction )/.exec(source)?.[0]
              : undefined
            const background = menuContent && discoverColorEditors(menuContent, css)?.colors.Background
            const layers = menuContent ? [
              { id: 'menu', label: 'DropdownMenu', source: { path, exportName } },
              { id: 'trigger', label: 'Trigger', parentId: 'menu', source: { path, exportName: 'DropdownMenuTrigger' } },
              { id: 'content', label: 'Content', parentId: 'menu', source: { path, exportName: 'DropdownMenuContent' },
                editor: background ? { choices: [], colors: { Background: background }, primitives } : undefined },
              { id: 'item', label: 'Item', parentId: 'content', source: { path, exportName: 'DropdownMenuItem' },
                editor: border && { ...border, primitives },
                axes: extractPreviewAxes(source, 'DropdownMenuItem').map((axis) =>
                  axis.id === 'variant' && axis.options.some(({ id }) => id === 'destructive')
                    ? { ...axis, defaultId: 'destructive' } : axis) },
            ] : undefined
            if (layers && !axes.some(({ id }) => id === 'state')) axes.push({
              id: 'state', defaultId: 'open',
              options: [{ id: 'open', props: { open: true } }, { id: 'closed', props: { open: false } }],
            })
            return send(res, 200, { previewModule: `/${path}?${query}`, border: border && { ...border, primitives }, layers, axes, visualControls: visual.controls })
          }
          if (action === 'keep') return send(res, 200, keep(root, String(payload.slug ?? '')))
          if (action === 'toss') return send(res, 200, toss(root, String(payload.slug ?? ''), typeof payload.reason === 'string' ? payload.reason : undefined))
          if (action === 'repository/connect') {
            const { connectRepository } = await server.ssrLoadModule('/packages/repository/src/index.ts') as RepositoryApi
            const connection = await connectRepository(payload as Parameters<typeof connectRepository>[0], { projectRoot: root })
            return send(res, 200, { connection })
          }
          if (action === 'repository/discover') {
            const { discoverDesignSystem } = await server.ssrLoadModule('/packages/repository/src/index.ts') as RepositoryApi
            const proposal = await discoverDesignSystem(payload.connection as RepositoryConnection)
            return send(res, 200, { proposal })
          }
          if (action === 'repository/approve') {
            const { approveDesignSystemProposal } = await server.ssrLoadModule('/packages/repository/src/index.ts') as RepositoryApi
            const approved = await approveDesignSystemProposal({
              connection: payload.connection as RepositoryConnection,
              proposal: payload.proposal as DesignSystemProposal,
              manifest: payload.manifest as DesignSystemManifest,
            })
            return send(res, 200, { approved })
          }
          if (action === 'repository/components') {
            const repository = await server.ssrLoadModule('/packages/repository/src/index.ts') as RepositoryApi
            const connection = payload.connection as RepositoryConnection
            const approved = repository.getApprovedDesignSystem(connection.id)
            if (!approved) throw new Error('Approve the connected design system before listing components')
            const components = await repository.discoverComponents(connection, approved.manifest.components)
            return send(res, 200, { components })
          }
          if (action === 'draft/create') {
            const repository = await server.ssrLoadModule('/packages/repository/src/index.ts') as RepositoryApi
            const runtime = await server.ssrLoadModule('/packages/runtime/src/index.ts') as RuntimeApi
            const connection = payload.connection as RepositoryConnection
            const approved = repository.getApprovedDesignSystem(connection.id)
            if (!approved) throw new Error('Approve the connected design system before creating a draft')
            const manifest = await repository.buildComponentManifest(String(payload.componentId ?? ''))
            const sources = await repository.readComponentEvidence(connection, manifest.id)
            const properties = runtime.extractPublicProperties(sources[manifest.source.path] ?? '', manifest.source.exportName)
            const derived = runtime.deriveControls(manifest, properties)
            const findings = runtime.validateDesignContract({
              repositoryId: connection.id, sourceCommit: manifest.source.commit, draftId: manifest.id, draftRevision: 0,
              componentId: manifest.id, componentPath: manifest.source.path, sources, manifest: approved.manifest,
              tokenNames: manifest.tokens.map((binding) => binding.token), behavioralRules: {},
            })
            const issues = [...derived.issues, ...findings.map(runtime.findingToIssue)]
            const canRender = manifest.repositoryId === approved.repositoryId && manifest.source.commit === approved.sourceCommit
              && hasLocalPreview(connection.id, manifest.source.path, manifest.source.exportName, manifest.source.commit)
            const canRenderExternal = connection.kind === 'local' && connection.path !== root
              && /^[\da-f]{40}$/.test(manifest.source.commit) && /^[$A-Z_a-z][$\w]*$/.test(manifest.source.exportName)
              && manifest.repositoryId === approved.repositoryId && manifest.source.commit === approved.sourceCommit
              && manifest.source.path.includes('/src/') && approved.manifest.tokens.some((path) => path.endsWith('.css'))
            if (canRenderExternal && connection.kind === 'local') {
              external.set(snapshotKey(connection.id, manifest.source.commit, manifest.source.path, manifest.source.exportName), {
                root: connection.path, commit: manifest.source.commit, path: manifest.source.path,
                exportName: manifest.source.exportName, sources, tokens: approved.manifest.tokens,
              })
            }
            if (!canRender && !canRenderExternal) issues.push({
              id: `preview-reconstruction:${manifest.id}`, draftId: manifest.id, draftRevision: 0,
              type: 'validation', severity: 'blocker', target: { kind: 'component', id: manifest.id },
              message: 'Canon cannot run this imported component at its pinned commit.',
              resolutionActions: ['review-source'], createdAt: new Date().toISOString(),
            })
            return send(res, 200, { manifest, approvedDesignSystem: { repositoryId: approved.repositoryId, sourceCommit: approved.sourceCommit }, controls: derived.controls, issues,
              ...(canRender ? { previewModule: `/${manifest.source.path}?canon-source=${manifest.source.commit}` } : {}) })
          }
          send(res, 404, { error: `Unknown action "${action}"` })
        } catch (error) {
          send(res, (error as { status?: number }).status ?? 500, { error: (error as Error).message })
        }
      })
    },
  }
}
