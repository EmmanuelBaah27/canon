import { localRevisionWorkbench } from '@/canon/local-revision-workbench'
import { workspaceRevisions } from '@/canon/workspace-revisions'
import css from '@/index.css?raw'
import theme from 'tailwindcss/theme.css?raw'

const revisions = workspaceRevisions('button-chat-edit')
const primitives = Object.fromEntries([...theme
  .matchAll(/--color-([a-z]+-\d+|black|white):\s*(oklch\([^;]+\)|#[\da-f]+);/g)]
  .map((match) => [match[1], match[2]]))

export const workbench = localRevisionWorkbench({ name: 'Button', revisions, css, primitives, editLabel: 'background' })

export function ButtonChatEdit() {
  const Preview = revisions.at(-1)?.Component
  return Preview ? <div className="grid h-full place-items-center"><Preview /></div> : null
}
