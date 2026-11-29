import type { ServerResponse } from 'node:http'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import type {
  ApprovedDesignSystem,
  DesignSystemManifest,
  DesignSystemProposal,
  RepositoryConnection,
} from '../packages/core/src/schemas.ts'
import { keep, toss } from '../scripts/verdict.mjs'
import { markTasteReviewed, tasteReviewStatus } from '../scripts/taste-review.mjs'
import { discoverColorEditors } from '../src/canon/visual-source.ts'
import { applyImportHistory, importHistory, type ImportedRevision } from '../src/canon/import-revision-history.ts'
import { externalPreview, type ExternalSource } from './external-preview.ts'

function deriveBorderEditor(source: string, css: string, exportName: string) {
  const editors = discoverColorEditors(source, css)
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
          if (action === 'draft/preview-module') {
            const localId = createHash('sha256').update(`local:${root}`).digest('hex').slice(0, 24)
            const { repositoryId, commit, path, exportName, revision, draftId } = payload
            const snapshot = external.get(snapshotKey(repositoryId, commit, path, exportName))
            if (snapshot) {
              const base = snapshot.sources[snapshot.path]
              const edits = JSON.parse(readFileSync(root + '/src/canon/import-revisions.json', 'utf8')) as ImportedRevision[]
              const next = typeof revision === 'string' ? applyImportHistory(base, importHistory(edits, {
                repositoryId: String(repositoryId), path: snapshot.path, exportName: snapshot.exportName,
                commit: snapshot.commit, draftId: typeof draftId === 'string' ? draftId : undefined,
              }), revision) : base
              const key = snapshotKey(repositoryId, commit, path, exportName, next)
              let bundle = bundles.get(key)
              if (!bundle) {
                bundle = externalPreview(snapshot, next)
                bundles.set(key, bundle)
              }
              try {
                const { border, ...frame } = await bundle
                return send(res, 200, { frame, border })
              } catch (error) {
                bundles.delete(key)
                throw error
              }
            }
            if (repositoryId !== localId || typeof path !== 'string' || typeof commit !== 'string'
              || !localPreviewExports.has(path) || localPreviewExports.get(path) !== exportName || !pinnedLocalPreview(root, commit)) {
              return send(res, 200, {})
            }
            const edit = typeof revision === 'string' ? revision : undefined
            const targetDraftId = typeof draftId === 'string' ? draftId : undefined
            const source = importedRevisionSource(root, path, commit, edit, targetDraftId)
            const css = readFileSync(root + '/src/index.css', 'utf8')
            const border = deriveBorderEditor(source, css, exportName as string)
            const primitives = border && css.includes('@import "tailwindcss"')
              ? Object.fromEntries([...readFileSync(root + '/node_modules/tailwindcss/theme.css', 'utf8')
                .matchAll(/--color-([a-z]+-\d+|black|white):\s*(oklch\([^;]+\)|#[\da-f]+);/g)].map((match) => [match[1], match[2]]))
              : undefined
            const query = new URLSearchParams({ 'canon-source': commit })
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
              { id: 'item', label: 'Item', parentId: 'content', source: { path, exportName: 'DropdownMenuItem' }, editor: border && { ...border, primitives } },
            ] : undefined
            return send(res, 200, { previewModule: `/${path}?${query}`, border: border && { ...border, primitives }, layers })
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
            const canRender = connection.kind === 'local' && connection.path === root
              && manifest.repositoryId === approved.repositoryId
              && localPreviewExports.get(manifest.source.path) === manifest.source.exportName
              && pinnedLocalPreview(root, manifest.source.commit)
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
