import type { Specimen } from '@/specimens'
import { ButtonChatEdit, workbench } from './button-chat-edit'

export const specimen: Specimen = {
  slug: 'button-chat-edit',
  kind: 'component',
  name: 'Button chat edit',
  hint: 'Undo the chat edit to remove Background from DialKit',
  idea: 'Add a Button background from chat and undo it in the draft.',
  width: 480,
  height: 320,
  films: [],
  Component: ButtonChatEdit,
  workbench,
  draft: { date: '2026-11-29', ingredients: [] },
}
