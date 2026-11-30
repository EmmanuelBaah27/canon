import type { SourceRevision } from './local-revision-workbench'

const modules = import.meta.glob<SourceRevision['Component']>(['../drafts/*/revisions/*.tsx', '../specimens/*/revisions/*.tsx'], {
  eager: true, import: 'default',
})
const sources = import.meta.glob<string>(['../drafts/*/revisions/*.tsx', '../specimens/*/revisions/*.tsx'], {
  eager: true, query: '?raw', import: 'default',
})

export function workspaceRevisions(slug: string): SourceRevision[] {
  const draft = `../drafts/${slug}/revisions/`
  const kept = `../specimens/${slug}/revisions/`
  return Object.keys(modules).filter((path) => (path.startsWith(draft) || path.startsWith(kept)) && typeof sources[path] === 'string')
    .sort()
    .map((path) => ({ id: path.slice(path.lastIndexOf('/') + 1, -4), source: sources[path], Component: modules[path] }))
}
