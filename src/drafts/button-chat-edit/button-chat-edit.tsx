import { SourceRevisionPreview } from '@/canon/source-revision-preview'
import { workspaceRevisions } from '@/canon/workspace-revisions'
import css from '@/index.css?raw'
import theme from 'tailwindcss/theme.css?raw'

const revisions = workspaceRevisions('button-chat-edit')
const primitives = Object.fromEntries([...theme
  .matchAll(/--color-([a-z]+-\d+|black|white):\s*(oklch\([^;]+\)|#[\da-f]+);/g)]
  .map((match) => [match[1], match[2]]))

export function ButtonChatEdit() {
  if (!revisions.length) return <p role="status">This draft has no source revision.</p>
  return <SourceRevisionPreview draftId="button-chat-edit" name="Button" revisions={revisions}
    selector="[data-chat-button]" css={css} primitives={primitives} editLabel="background" />
}
