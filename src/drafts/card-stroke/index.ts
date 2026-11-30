import type { Specimen } from '@/specimens'
import { CardStroke, workbench } from './card-stroke'

export const specimen: Specimen = {
  slug: 'card-stroke',
  kind: 'component',
  name: 'Card stroke',
  hint: 'Undo the stroke to remove its DialKit group',
  idea: 'Add a Card stroke from chat and undo it in the draft.',
  width: 480,
  height: 320,
  films: [],
  Component: CardStroke,
  workbench,
  draft: { date: '2026-11-29', ingredients: [] },
}
