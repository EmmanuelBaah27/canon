import { localRevisionWorkbench } from '@/canon/local-revision-workbench'
import css from '@/index.css?raw'
import theme from 'tailwindcss/theme.css?raw'
import before from './card-before.tsx?raw'
import after from './card.tsx?raw'
import { CardBefore } from './card-before'
import { Card } from './card'

const revisions = [
  { id: 'before', source: before, Component: CardBefore },
  { id: 'stroke', source: after, Component: Card },
]
const primitives = Object.fromEntries([...theme
  .matchAll(/--color-([a-z]+-\d+|black|white):\s*(oklch\([^;]+\)|#[\da-f]+);/g)]
  .map((match) => [match[1], match[2]]))

export const workbench = localRevisionWorkbench({ name: 'Card', revisions, css, primitives, editLabel: 'stroke' })

export function CardStroke() {
  return <div className="grid h-full place-items-center"><Card /></div>
}
