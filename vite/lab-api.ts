import type { ServerResponse } from 'node:http'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { ApprovedDesignSystemSchema } from '../packages/core/src/schemas.ts'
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
import { workbenchValues } from '../src/canon/workbench-selection.ts'
import { borderVisibleByDefault, discoverColorEditors, importedColorPalette, importedSemanticColors, importedThemeColors, previewBackgroundOpacity } from '../src/canon/visual-source.ts'
import { applyImportHistory, importHistory, type ImportedRevision } from '../src/canon/import-revision-history.ts'
import { applySpans, checkoutCommit, maskVisualRanges, pinnedText, planDraftSourceEdits, sourceApprovals, visualDraft } from './source-approval.ts'
import { colorPreview } from '../src/canon/color-trial.ts'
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

const isolatedCanonExports = new Map([
  ...localPreviewExports,
  ['src/components/ui/dialog.tsx', 'Dialog'],
  ['src/components/ui/toggle-group.tsx', 'ToggleGroup'],
  ['src/components/ui/tooltip.tsx', 'Tooltip'],
])

const overlayContentOwners = new Map([
  ['src/components/ui/tooltip.tsx', 'TooltipContent'],
  ['src/components/ui/dialog.tsx', 'DialogContent'],
  ['src/components/ui/dropdown-menu.tsx', 'DropdownMenuContent'],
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
      // The shell can change its monospace font or toast dependency without changing a pinned component.
      const comparable = (text: string) => {
        if (path === 'package.json') return text
          .replace(/^ +"sonner": "[^"]+",\n/gm, '')
          .replace(/^ +"@fontsource-variable\/(?:geist-mono|jetbrains-mono)": "[^"]+",\n/gm, '')
        if (path === 'pnpm-lock.yaml') return text
          .replace(/^      sonner:\n        specifier: [^\n]+\n        version: [^\n]+\n/gm, '')
          .replace(/^  sonner@[^\n]+:\n(?:    [^\n]+\n)+\n/gm, '')
          .replace(/^      '@fontsource-variable\/(?:geist-mono|jetbrains-mono)':\n        specifier: [^\n]+\n        version: [^\n]+\n/gm, '')
          .replace(/^  '@fontsource-variable\/(?:geist-mono|jetbrains-mono)@[^']+':(?: \{\}|\n    resolution: [^\n]+)\n\n/gm, '')
        if (path !== 'src/index.css') return text
        return text
          .replace(/^@import "@fontsource-variable\/(?:geist-mono|jetbrains-mono)";\n/m, '')
          .replace(/^  --font-mono: "(?:Geist Mono|JetBrains Mono) Variable",/m, '  --font-mono: ')
          .replace(/^  --visual-(?:border-colors|component-color-prefixes):[^;\n]*;\n/gm, '')
          .replace(/^@source inline\("\{dark:,\}bg-destructive\/\{0\.\.100\.\.5\}"\);\n/m, '')
          .replace(/^@source inline\("hover:bg-primary\/\{85,95\} md:text-\{xs,base\}"\);\n/m, '')
      }
      return comparable(pinned) === comparable(current)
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

type RepositorySourceReader = (connection: RepositoryConnection) => Promise<{ root: string; commit: string }>

type PromotionProposal = { path: string; code: string; entry?: { path: string; code: string } }
type PromotionCandidate = { id: string; name: string; proposal?: PromotionProposal; uses: { path: string; line: number; column: number }[] }

interface PromotionApi {
  approvePromotion: (connection: RepositoryConnection, approved: ApprovedDesignSystem, id: string, proposal: PromotionProposal) => Promise<{ branch: string }>
  mergePromotion: (connection: RepositoryConnection, approved: ApprovedDesignSystem, id: string) => Promise<string>
}

interface RuntimeApi {
  componentVisualSlots: (source: string, exportName: string) => {
    excluded: { start: number; end: number }[]
    slots: {
      slot: string; start: number; end: number; attributeEnd: number; canPreviewAppearance: boolean
      label?: string; fixed?: { variant?: string; size?: string }
    }[]
  }
  componentBodyRange: (source: string, exportName: string) => { start: number; end: number } | undefined
  extractPreviewAxes: (source: string, exportName: string) => PreviewAxis[]
  extractPublicProperties: (source: string, exportName: string) => unknown[]
  componentTakesNoParameters: (source: string, exportName: string) => boolean
  sourceDiscoveryIssues: (componentId: string, properties: readonly unknown[]) => import('../packages/core/src/schemas.ts').Issue[]
  deriveControls: (manifest: import('../packages/core/src/schemas.ts').ComponentManifest, properties?: readonly unknown[]) => { controls: unknown[]; issues: import('../packages/core/src/schemas.ts').Issue[] }
  validateDesignContract: (input: Record<string, unknown>) => import('../packages/core/src/schemas.ts').DesignFinding[]
  findingToIssue: (finding: import('../packages/core/src/schemas.ts').DesignFinding) => import('../packages/core/src/schemas.ts').Issue
}

interface ConnectedTypographyApi {
  saveConnectedColor: (connection: RepositoryConnection, path: string, name: string, before: string, value: string) => Promise<object>
  connectedTokens: (connection: RepositoryConnection) => Promise<{ name: string; value: string; path: string; dark: boolean }[]>
  connectedTypography: (connection: RepositoryConnection) => Promise<object[]>
  saveConnectedTypography: (connection: RepositoryConnection, name: string, values: unknown) => Promise<object>
  applyConnectedTypography: (connection: RepositoryConnection, id: string) => Promise<object>
}

const send = (res: ServerResponse, status: number, body: object) => {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(body))
}

export function labApi(root: string): Plugin {
  const approvals = sourceApprovals()
  const approvalDirectory = root + '/.canon/cache/design-approvals'
  const approvalPath = (id: string, commit: string) => approvalDirectory + '/' + createHash('sha256').update(JSON.stringify([id, commit])).digest('hex') + '.json'
  function saveDesignApproval(approved: ApprovedDesignSystem) {
    mkdirSync(approvalDirectory, { recursive: true, mode: 0o700 })
    const path = approvalPath(approved.repositoryId, approved.sourceCommit)
    const temporary = path + '.' + process.pid + '.tmp'
    writeFileSync(temporary, JSON.stringify(approved), { mode: 0o600 })
    renameSync(temporary, path)
  }
  function loadDesignApproval(repositoryId: string, commit: string) {
    if (!/^[\da-f]{40}$/.test(commit)) return
    const path = approvalPath(repositoryId, commit)
    if (!existsSync(path)) return
    const parsed = ApprovedDesignSystemSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')))
    if (parsed.success && parsed.data.repositoryId === repositoryId && parsed.data.sourceCommit === commit) return parsed.data
  }
  async function restoreDesignApproval(repository: RepositoryApi, connection: RepositoryConnection, connect: RepositorySourceReader, expectedCommit?: string) {
    if (!connection) return
    let active = connection
    let source = await connect(active).catch(() => undefined)
    if (!source) {
      active = await repository.connectRepository(connection.kind === 'local'
        ? { kind: 'local', path: connection.path } : { kind: 'github', url: connection.url }, { projectRoot: root })
      if (active.id !== connection.id) throw new Error('The repository location changed. Reconnect it before reviewing edits.')
      source = await connect(active)
    }
    if (expectedCommit && source.commit !== expectedCommit) {
      throw new Error('The checkout is at a different commit from this draft. Create a draft from the current checkout before applying changes.')
    }
    const current = repository.getApprovedDesignSystem(active.id)
    const approved = current?.sourceCommit === source.commit ? current : loadDesignApproval(active.id, source.commit)
    if (!approved) return
    if (active !== connection || !current) await repository.discoverComponents(active, approved.manifest.components)
    return { approved, connection: active, source }
  }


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
  function approvedPinnedPreview(repositoryId: unknown, path: unknown, exportName: unknown, commit: unknown): ExternalSource | undefined {
    if (typeof repositoryId !== 'string' || !matchesCheckout(repositoryId)
      || typeof path !== 'string' || typeof exportName !== 'string' || isolatedCanonExports.get(path) !== exportName
      || typeof commit !== 'string' || !/^[\da-f]{40}$/.test(commit)) return
    const approved = loadDesignApproval(repositoryId, commit)
    if (!approved || !approved.manifest.components.some((dir) => path.startsWith(dir + '/'))
      || !approved.manifest.tokens.some((file) => file.endsWith('.css'))) return
    execFileSync('git', ['merge-base', '--is-ancestor', commit, 'HEAD'], { cwd: root, stdio: 'ignore' })
    return { root, commit, path, exportName, sources: { [path]: pinnedText(root, commit, path) }, tokens: approved.manifest.tokens }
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
            const commit = payload.commit
            const componentId = payload.componentId
            const { getRepositorySource } = await server.ssrLoadModule('/packages/repository/src/connect.ts') as { getRepositorySource: RepositorySourceReader }
            const restored = typeof commit === 'string' && await restoreDesignApproval(repository, payload.connection as RepositoryConnection, getRepositorySource, commit)
            if (typeof componentId !== 'string' || typeof commit !== 'string' || !restored) {
              return send(res, 409, { error: 'Approve this repository once in Lab to enable Review edits for this commit.' })
            }
            const { connection, approved, source: attached } = restored
            const manifest = await repository.buildComponentManifest(componentId)
            if (manifest.repositoryId !== connection.id || manifest.source.commit !== commit || !draftId.startsWith(componentId + '-')) {
              return send(res, 409, { error: 'The draft does not match the approved source.' })
            }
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
            const targets = requested.map(({ part, slot, choices, values }) => {
              if (typeof part !== 'string' || (part !== exportName && !(exportName === 'DropdownMenu'
                && ['DropdownMenuContent', 'DropdownMenuItem'].includes(part)))) {
                throw new Error('The edit does not match a source-owned layer.')
              }
              const ownership = runtime.componentVisualSlots(editedSource, part)
              const binding = ownership.slots.find((entry) => entry.slot === slot)
              const range = slot === undefined ? runtime.componentBodyRange(editedSource, part) : binding
              if (!range) throw new Error('Canon cannot locate this source definition.')
              const axes = runtime.extractPreviewAxes(editedSource, part)
              const selected = (id: PreviewAxis['id']) => {
                const axis = axes.find((entry) => entry.id === id)
                return axis?.options.find((option) => option.id === choices?.[id])?.id ?? axis?.defaultId
              }
              return { range, excluded: slot === undefined ? ownership.excluded : [], name: typeof slot === 'string' ? slot : part, values: values && typeof values === 'object' ? values : {},
                configuration: { variant: selected('variant'), size: selected('size'), state: selected('state'), ...binding?.fixed } }
            })
            const { changes, semanticTokens, colorChoices } = planDraftSourceEdits({
              root: destination, commit, path, source, editedSource, tokenPaths: approved.manifest.tokens,
            }, targets)
            return send(res, 200, {
              ...(changes.length ? approvals.prepare(destination, draftId, draftRevision, changes) : { files: [] }),
              semanticTokens, colorChoices,
            })
          }
          if (action === 'draft/preview-module') {
            const { extractPreviewAxes, componentBodyRange, componentVisualSlots, extractPublicProperties, sourceDiscoveryIssues } = await server.ssrLoadModule('/packages/runtime/src/index.ts') as RuntimeApi
            const { repositoryId, commit, path, exportName, revision, draftId, componentId } = payload
            const discoveryIssues = (source: string) => typeof componentId === 'string'
              ? sourceDiscoveryIssues(componentId, extractPublicProperties(source, String(exportName))) : undefined
            const previewConfig = (axes: PreviewAxis[]) => {
              const selected = (id: PreviewAxis['id']) => {
                const axis = axes.find((entry) => entry.id === id)
                return axis?.options.find((option) => option.id === payload[id])?.id ?? axis?.defaultId
              }
              return { variant: selected('variant'), size: selected('size'), state: selected('state'), dark: payload.dark === true, medium: payload.medium === true }
            }
            const layerDrafts = (source: string, css: string, name: string, configuration: ReturnType<typeof previewConfig>, primitives: Record<string, string>) => {
              const semanticPalette = !Object.keys(primitives).length
              const palette = semanticPalette ? importedSemanticColors(css, configuration.dark) : primitives
              const { slots, excluded } = componentVisualSlots(source, name)
              const ownedSource = maskVisualRanges(source, excluded)
              const saved = workbenchValues(payload, 'layerEdits')
              const inner = slots.map(({ slot, canPreviewAppearance, attributeEnd, label, fixed, ...range }) => {
                const values = workbenchValues(saved, slot)
                const config = { ...configuration, ...fixed }
                const visual = visualDraft(source, css, config, values.visualSlots, range)
                const evidence = canPreviewAppearance && discoverColorEditors(source.slice(range.start, range.end), css, config)
                const editor = evidence && { ...evidence, primitives: Object.keys(palette).length ? palette : undefined, semanticPalette, themeColors: importedThemeColors(css, config.dark) }
                if (editor) {
                  const width = typeof values.borderWidth === 'string' && /^(?:1|2|4|8)$/.test(values.borderWidth)
                    ? Number(values.borderWidth) : undefined
                  const visibleByDefault = borderVisibleByDefault(editor.original, editor.width)
                  const showBorder = values.borderVisible ?? visibleByDefault
                  const opacity = visual.controls.find(({ label }) => label === 'Opacity')
                  const style = {
                    borderWidth: editor.original ? values.borderVisible === false ? 0 : width ?? (showBorder && editor.width === 0 ? 1 : undefined) : undefined,
                    borderColor: editor.original && showBorder ? colorPreview(editor, values, 'Border') ?? (!borderVisibleByDefault(editor.original) ? 'currentColor' : undefined) : undefined,
                    backgroundColor: editor.colors.Background ? colorPreview(editor, values, 'Background') ?? previewBackgroundOpacity(
                      opacity, opacity && workbenchValues(values, 'visualSlots')[opacity.id], undefined, true,
                    ) : undefined,
                    color: editor.colors.Text ? colorPreview(editor, values, 'Text') : undefined,
                  }
                  if (Object.values(style).some((value) => value !== undefined)) {
                    visual.spans.push({ offset: attributeEnd, before: '', after: ` style={${JSON.stringify(style)}}` })
                  }
                }
                if (label && (editor || visual.controls.length)) {
                  const identity = ` data-canon-source-slot=${JSON.stringify(slot)} data-canon-source-label=${JSON.stringify(label)}`
                  visual.spans.push({ offset: attributeEnd, before: '', after: identity })
                }
                return { slot, editor, ...visual }
              })
              const root = visualDraft(ownedSource, css, configuration, payload.visualSlots, componentBodyRange(source, name))
              return {
                ownedSource, root, spans: [...root.spans, ...inner.flatMap(({ spans }) => spans)],
                slotEditors: inner.flatMap(({ slot, editor, controls }) => controls.length || editor ? [{ slot, editor, controls }] : []),
              }
            }
            const snapshot = external.get(snapshotKey(repositoryId, commit, path, exportName))
              ?? (hasLocalPreview(repositoryId, path, exportName, commit) ? undefined : approvedPinnedPreview(repositoryId, path, exportName, commit))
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
              const owner = overlayContentOwners.get(snapshot.path) ?? snapshot.exportName
              const visual = layerDrafts(next, theme, owner, config, importedColorPalette(theme, config.dark))
              const preview = applySpans(next, visual.spans)
              const key = snapshotKey(repositoryId, commit, path, exportName, preview)
              let bundle = bundles.get(key)
              if (!bundle) {
                bundle = externalPreview(snapshot, preview)
                bundles.set(key, bundle)
              }
              try {
                const { borderFor, ...frame } = await bundle
                const ownerRange = owner === snapshot.exportName ? undefined : componentBodyRange(next, owner)
                const border = borderFor(config, ownerRange ? visual.ownedSource.slice(ownerRange.start, ownerRange.end) : visual.ownedSource)
                const layers = owner === snapshot.exportName ? undefined : [{
                  id: 'root', label: snapshot.exportName, source: { path: snapshot.path, exportName: owner },
                  editor: border, visualControls: visual.root.controls,
                }]
                return send(res, 200, { frame, discoveryIssues: discoveryIssues(next), border, layers, axes, visualControls: visual.root.controls, slotEditors: visual.slotEditors })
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
            const primitives = importedColorPalette(css, payload.dark === true)
            const owner = exportName === 'DropdownMenu' ? 'DropdownMenuItem' : exportName as string
            const visual = layerDrafts(source, css, owner, previewConfig(extractPreviewAxes(source, owner)), primitives)
            const border = deriveBorderEditor(exportName === 'DropdownMenu' ? source : visual.ownedSource, css, exportName as string, previewConfig(axes))
            const query = new URLSearchParams({ 'canon-source': commit })
            const contentVisual = exportName === 'DropdownMenu'
              ? visualDraft(source, css, previewConfig([]), payload.contentVisualSlots, componentBodyRange(source, 'DropdownMenuContent'))
              : undefined
            const previewSource = applySpans(source, [...visual.spans, ...(contentVisual?.spans ?? [])])
            if (previewSource !== source) {
              const version = createHash('sha256').update(previewSource).digest('hex')
              draftModules.set(snapshotKey(commit, path, version), previewSource)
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
              { id: 'trigger', label: 'Menu trigger', parentId: 'menu', source: { path, exportName: 'DropdownMenuTrigger' } },
              { id: 'content', label: 'Menu panel', parentId: 'menu', source: { path, exportName: 'DropdownMenuContent' },
                visualControls: contentVisual?.controls, editor: background ? { choices: [], colors: { Background: background }, primitives } : undefined },
              { id: 'item', label: 'Menu item', parentId: 'content', source: { path, exportName: 'DropdownMenuItem' },
                visualControls: visual.root.controls, editor: border && { ...border, primitives },
                axes: extractPreviewAxes(source, 'DropdownMenuItem').map((axis) =>
                  axis.id === 'variant' && axis.options.some(({ id }) => id === 'destructive')
                    ? { ...axis, defaultId: 'destructive' } : axis) },
            ] : undefined
            if (layers && !axes.some(({ id }) => id === 'state')) axes.push({
              id: 'state', defaultId: 'open',
              options: [{ id: 'open', props: { open: true } }, { id: 'closed', props: { open: false } }],
            })
            return send(res, 200, { previewModule: `/${path}?${query}`, discoveryIssues: discoveryIssues(source), border: border && { ...border, primitives }, layers, axes, visualControls: visual.root.controls, slotEditors: visual.slotEditors })
          }
          if (action === 'tokens/list' || action === 'tokens/save-color' || action === 'tokens/apply' || action === 'typography/list' || action === 'typography/save' || action === 'typography/apply') {
            if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) return send(res, 415, { error: 'Expected JSON' })
            const repository = await server.ssrLoadModule('/packages/repository/src/index.ts') as RepositoryApi
            const { getRepositorySource } = await server.ssrLoadModule('/packages/repository/src/connect.ts') as { getRepositorySource: RepositorySourceReader }
            const restored = await restoreDesignApproval(repository, payload.connection as RepositoryConnection, getRepositorySource)
            if (!restored) return send(res, 409, { error: 'Approve the current design system before viewing or editing its tokens' })
            const { connection, approved } = restored
            if (repository.getApprovedDesignSystem(connection.id)?.sourceCommit !== approved.sourceCommit) {
              const { restoreApprovedDesignSystem } = await server.ssrLoadModule('/packages/repository/src/design-system.ts') as {
                restoreApprovedDesignSystem: (connection: RepositoryConnection, approval: ApprovedDesignSystem) => Promise<void>
              }
              await restoreApprovedDesignSystem(connection, approved)
            }
            const typography = await server.ssrLoadModule('/packages/integration/src/connected-typography.ts') as ConnectedTypographyApi
            if (action === 'tokens/list') return send(res, 200, { tokens: await typography.connectedTokens(connection) })
            if (action === 'tokens/save-color') return send(res, 200, await typography.saveConnectedColor(connection, String(payload.path ?? ''), String(payload.name ?? ''), String(payload.before ?? ''), String(payload.value ?? '')))
            if (action === 'typography/list') return send(res, 200, { styles: await typography.connectedTypography(connection) })
            if (action === 'typography/save') return send(res, 200, await typography.saveConnectedTypography(connection, String(payload.name ?? ''), payload.values))
            return send(res, 200, await typography.applyConnectedTypography(connection, String(payload.id ?? '')))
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
            saveDesignApproval(approved)
            return send(res, 200, { approved })
          }
          if (action === 'repository/components' || action === 'repository/promotion-candidates' || action === 'repository/approve-promotion' || action === 'repository/merge-promotion') {
            const repository = await server.ssrLoadModule('/packages/repository/src/index.ts') as RepositoryApi
            const { getRepositorySource } = await server.ssrLoadModule('/packages/repository/src/connect.ts') as { getRepositorySource: RepositorySourceReader }
            const restored = await restoreDesignApproval(repository, payload.connection as RepositoryConnection, getRepositorySource)
            if (!restored) throw new Error('Approve the connected design system before listing components')
            const { connection, approved } = restored
            if (action === 'repository/merge-promotion' && connection.kind === 'local') {
              const { mergePromotion } = await server.ssrLoadModule('/packages/repository/src/promote.ts') as PromotionApi
              const sourceCommit = await mergePromotion(connection, approved, String(payload.id))
              const refreshed = await repository.connectRepository({ kind: 'local', path: connection.path }, { projectRoot: root })
              const { restoreApprovedDesignSystem } = await server.ssrLoadModule('/packages/repository/src/design-system.ts') as {
                restoreApprovedDesignSystem: (connection: RepositoryConnection, approval: ApprovedDesignSystem) => Promise<void>
              }
              // The verified merge adds exactly one file under the existing approved component path.
              const nextApproval = { ...approved, sourceCommit }
              await restoreApprovedDesignSystem(refreshed, nextApproval)
              saveDesignApproval(nextApproval)
              return send(res, 200, {})
            }
            if (action === 'repository/approve-promotion') {
              const { approvePromotion } = await server.ssrLoadModule('/packages/repository/src/promote.ts') as PromotionApi
              return send(res, 200, await approvePromotion(connection, approved, String(payload.id), payload.proposal as PromotionProposal))
            }
            if (action === 'repository/promotion-candidates') {
              const { discoverPromotionCandidates } = await server.ssrLoadModule('/packages/repository/src/discover.ts') as {
                discoverPromotionCandidates: (connection: RepositoryConnection, roots: readonly string[]) => Promise<PromotionCandidate[]>
              }
              return send(res, 200, { candidates: await discoverPromotionCandidates(connection, approved.manifest.components) })
            }
            const components = await repository.discoverComponents(connection, approved.manifest.components)
            return send(res, 200, { components })
          }
          if (action === 'draft/create' || action === 'repository/component-preview') {
            const repository = await server.ssrLoadModule('/packages/repository/src/index.ts') as RepositoryApi
            const runtime = await server.ssrLoadModule('/packages/runtime/src/index.ts') as RuntimeApi
            const { getRepositorySource } = await server.ssrLoadModule('/packages/repository/src/connect.ts') as { getRepositorySource: RepositorySourceReader }
            const restored = await restoreDesignApproval(repository, payload.connection as RepositoryConnection, getRepositorySource)
            if (!restored) throw new Error('Approve the connected design system before creating a draft')
            const { connection, approved } = restored
            const manifest = await repository.buildComponentManifest(String(payload.componentId ?? ''))
            const sources = await repository.readComponentEvidence(connection, manifest.id)
            const canRenderExternal = connection.kind === 'local' && connection.path !== root
              && /^[\da-f]{40}$/.test(manifest.source.commit) && /^[$A-Z_a-z][$\w]*$/.test(manifest.source.exportName)
              && manifest.repositoryId === approved.repositoryId && manifest.source.commit === approved.sourceCommit
              && (manifest.source.path.startsWith('src/') || manifest.source.path.includes('/src/')) && approved.manifest.tokens.some((path) => path.endsWith('.css'))
            if (action === 'repository/component-preview') {
              const { path, exportName, commit } = manifest.source
              const canonSource = manifest.repositoryId === approved.repositoryId && commit === approved.sourceCommit
                && connection.id === localId && isolatedCanonExports.get(path) === exportName
              const previewRoot = canonSource ? root : canRenderExternal && connection.kind === 'local' ? connection.path : undefined
              if (!previewRoot) return send(res, 200, {})
              const { resolveImportedPreview } = await server.ssrLoadModule('/src/canon/preview-content.ts') as {
                resolveImportedPreview: (component: typeof manifest, values: Record<string, unknown>) => { kind: string; props: Record<string, unknown> }
              }
              const example = resolveImportedPreview(manifest, {})
              // A component that declares no parameters renders as is, so it needs no example props.
              const takesNoProps = runtime.componentTakesNoParameters(sources[path] ?? '', exportName)
              if (example.kind === 'Preview unavailable' && !canonSource && !takesNoProps) return send(res, 200, {})
              const { html, channel } = await externalPreview(
                { root: previewRoot, commit, path, exportName, sources, tokens: approved.manifest.tokens },
                sources[path], true,
              )
              return send(res, 200, { frame: { html, channel }, props: example.props })
            }
            const properties = runtime.extractPublicProperties(sources[manifest.source.path] ?? '', manifest.source.exportName)
            const derived = runtime.deriveControls(manifest, properties)
            const findings = runtime.validateDesignContract({
              repositoryId: connection.id, sourceCommit: manifest.source.commit, draftId: manifest.id, draftRevision: 0,
              componentId: manifest.id, componentPath: manifest.source.path, sources, manifest: approved.manifest,
              tokenNames: manifest.tokens.map((binding) => binding.token), behavioralRules: {},
            })
            const issues = [...derived.issues, ...findings.map((finding) => runtime.findingToIssue(finding))]
            const canRender = manifest.repositoryId === approved.repositoryId && manifest.source.commit === approved.sourceCommit
              && hasLocalPreview(connection.id, manifest.source.path, manifest.source.exportName, manifest.source.commit)
            if (canRenderExternal && connection.kind === 'local') {
              external.set(snapshotKey(connection.id, manifest.source.commit, manifest.source.path, manifest.source.exportName), {
                root: connection.path, commit: manifest.source.commit, path: manifest.source.path,
                exportName: manifest.source.exportName, sources, tokens: approved.manifest.tokens,
              })
            }
            if (!canRender && !canRenderExternal && !(connection.id === localId
              && isolatedCanonExports.get(manifest.source.path) === manifest.source.exportName)) issues.push({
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
