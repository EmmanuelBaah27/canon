import { localRevisionWorkbench } from '@/canon/local-revision-workbench'
import { workspaceRevisions } from '@/canon/workspace-revisions'
import { importedThemeColors } from '@/canon/visual-source'
import css from '@/index.css?raw'

const revisions = workspaceRevisions('button-chat-edit')
const colors = importedThemeColors(css)
const primitives = Object.fromEntries([...css.matchAll(/--color-([\w-]+-\d+|black|white)\s*:/g)]
  .flatMap(([, name]) => colors[name] ? [[name, colors[name]]] : []))

export const workbench = localRevisionWorkbench({ name: 'Button', revisions, css, primitives, editLabel: 'background' })

export function ButtonChatEdit() {
  const Preview = revisions.at(-1)?.Component
  return Preview ? <div className="grid h-full place-items-center"><Preview /></div> : null
}
