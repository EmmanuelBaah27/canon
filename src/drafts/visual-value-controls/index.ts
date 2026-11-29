import type { Specimen } from '@/specimens'
import { VisualValueWorkbench } from './workbench'

export const specimen: Specimen = {
  slug: 'visual-value-controls',
  kind: 'component',
  name: 'Visual value controls',
  hint: 'Edit the workspace name',
  idea: 'Tune the source values of a compact form and copy the changes.',
  width: 640,
  height: 480,
  films: ['visual-value-controls'],
  Component: VisualValueWorkbench,
  draft: { date: '2026-11-29', ingredients: [] },
}
