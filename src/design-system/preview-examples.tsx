import { CheckIcon, SaveIcon } from '@/components/ui/icons'
import type { ReactNode } from 'react'
import presentation from './visual-editor.json'

type Example = (context: { saved: boolean }) => {
  children: ReactNode
  accessibleLabel: string
}

const examples: Record<string, Example> = {
  saveIcon: ({ saved }) => ({
    children: saved ? <CheckIcon size={16} aria-hidden="true" /> : <SaveIcon size={16} aria-hidden="true" />,
    accessibleLabel: saved ? 'Saved' : 'Save name',
  }),
}

export type PreviewExampleBinding = {
  component: string
  when: Record<string, readonly string[]>
  example: string
}

export function resolvePreviewExample<T>(
  bindings: readonly PreviewExampleBinding[],
  registry: Record<string, T>,
  component: string,
  props: Record<string, string | undefined>,
) {
  const binding = bindings.find((entry) =>
    entry.component === component && Object.entries(entry.when).every(([prop, values]) =>
      values.some((value) => value === props[prop])))
  return binding && Object.hasOwn(registry, binding.example) ? registry[binding.example] : undefined
}

export function resolveCanonPreviewExample(component: string, props: Record<string, string | undefined>) {
  return resolvePreviewExample(presentation.previewExamples, examples, component, props)
}
