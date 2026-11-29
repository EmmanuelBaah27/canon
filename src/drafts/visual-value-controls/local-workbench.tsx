import { useEffect, useState, type CSSProperties } from 'react'
import buttonSource from '@/components/ui/button.tsx?raw'
import inputSource from '@/components/ui/input.tsx?raw'
import theme from '@/index.css?raw'
import palette from 'tailwindcss/theme.css?raw'
import cardSource from './visual-value-controls.tsx?raw'
import type { LocalWorkbenchDefinition, LocalWorkbenchValues } from '@/canon/local-workbench'
import type { PreviewAxis } from '../../../packages/runtime/src/preview-axis'
import { borderClass, borderProposalName, borderWidthOverride, primitiveBorderTrial, type BorderEvidence } from '@/canon/visual-editors'
import { codeDiff, discover, discoverColorEditors, draftPath, paths, replaceValues, variantBranches, visualControls, visualState, type Layer } from '@/canon/visual-source'
import { RenderedLayerBoundary } from '@/canon/rendered-layer-boundary'
import { workbenchValues } from '@/canon/workbench-selection'
import { VisualValueControls } from './visual-value-controls'

const demoPath = import.meta.url.includes('/src/specimens/') ? draftPath.replace('/drafts/', '/specimens/') : draftPath
const definitionPaths = { ...paths, Card: demoPath }
const sources = { Button: buttonSource, Input: inputSource, Card: cardSource }
const ids: Layer[] = ['Card', 'Input', 'Button']
const layerTargets = { Card: 'form', Input: '[data-slot="input"]', Button: '[data-slot="trigger"]' }
const primitives = Object.fromEntries([...palette.matchAll(/--color-([a-z]+-\d+|black|white):\s*(oklch\([^;]+\)|#[\da-f]+);/g)]
  .map((match) => [match[1], match[2]]))
const definitions = Object.fromEntries(ids.map((id) => [id, discover(sources[id], theme)]))

function isLayer(id: string): id is Layer {
  return Object.hasOwn(sources, id)
}

function editorFor(id: Layer, choices: Record<string, string>): BorderEvidence | undefined {
  const editor = discoverColorEditors(sources[id], theme, choices)
  return editor && { ...editor, primitives }
}

function editsFor(id: Layer, values: LocalWorkbenchValues) {
  const candidates = workbenchValues(values[id] ?? {}, 'visualSlots')
  return Object.fromEntries(definitions[id].flatMap((slot) =>
    typeof candidates[slot.id] === 'string' && candidates[slot.id] !== slot.original && slot.choices.includes(candidates[slot.id] as string)
      ? [[slot.id, candidates[slot.id] as string]] : []))
}

function axesFor(id: Layer): PreviewAxis[] {
  const axes: PreviewAxis[] = id === 'Button' ? (['variant', 'size'] as const).map((axis) => ({
    id: axis, defaultId: 'default',
    options: variantBranches(sources[id], axis).map(({ name }) => ({ id: name, props: { [axis]: name } })),
  })) : []
  const states = ['disabled', 'invalid'].filter((state) =>
    definitions[id].some((slot) => visualState(slot.context) === (state === 'invalid' ? 'aria-invalid' : state)))
  if (states.length) axes.push({ id: 'state', defaultId: 'default', options: [
    { id: 'default', props: {} }, ...states.map((state) => ({ id: state, props: { state } })),
  ] })
  return axes
}

export const localWorkbench: LocalWorkbenchDefinition = {
  rootId: 'Card',
  layers: ids.map((id) => ({ id, label: id, parentId: id === 'Card' ? undefined : 'Card', source: { path: definitionPaths[id], exportName: id } })),
  describe(id, choices, context) {
    return isLayer(id) ? {
      axes: axesFor(id), editor: editorFor(id, choices),
      properties: visualControls(sources[id], theme, { ...choices, ...context }),
    } : { axes: [], properties: [] }
  },
  Preview({ choices, values, onSelectLayer, onRenderedLayers }) {
    const [snapshot, setSnapshot] = useState<{ query: string; Component: typeof VisualValueControls }>()
    const visual = new URLSearchParams({ visual: '1' })
    for (const id of ids) {
      for (const [slot, value] of Object.entries(editsFor(id, values))) visual.set(id + '/' + slot, value)
    }
    const query = visual.size > 1 ? visual.toString() : ''
    const [error, setError] = useState('')
    useEffect(() => {
      if (!query) return
      let active = true
      void import(/* @vite-ignore */ `/${demoPath}?${query}`).then((module) => {
        if (active) {
          setSnapshot({ query, Component: module.VisualValueControls })
          setError('')
        }
      }, () => { if (active) setError('Could not update the draft preview.') })
      return () => { active = false }
    }, [query])
    const Preview = query ? snapshot?.Component ?? VisualValueControls : VisualValueControls
    const appearance = Object.fromEntries(ids.map((id) => {
      const editor = editorFor(id, choices[id] ?? {})
      const draft = values[id] ?? {}
      const trial = (property: string) => editor && primitiveBorderTrial(editor, draft[`try${property}Color`])?.value
      const style: CSSProperties = {
        backgroundColor: trial('Background'), color: trial('Text'),
        borderColor: draft.borderVisible === false ? undefined : trial('Border'),
        borderWidth: editor && borderWidthOverride(editor, draft),
      }
      return [id, { style, className: editor && borderClass(editor, draft) }]
    }))
    return <>
      <div className="contents" onClickCapture={(event) => {
        if (!(event.target instanceof Element)) return
        if (event.target.closest('[data-slot="trigger"]')) onSelectLayer('Button')
        else if (event.target.closest('[data-slot="input"]')) onSelectLayer('Input')
        else if (event.target.closest('form')) onSelectLayer('Card')
      }}>
        <RenderedLayerBoundary onLayers={onRenderedLayers} targets={layerTargets}>
          <Preview variant={choices.Button?.variant as NonNullable<Parameters<typeof VisualValueControls>[0]>['variant']}
            size={choices.Button?.size as NonNullable<Parameters<typeof VisualValueControls>[0]>['size']}
            states={{
              Input: choices.Input?.state === 'invalid' ? 'aria-invalid' : choices.Input?.state,
              Button: choices.Button?.state === 'invalid' ? 'aria-invalid' : choices.Button?.state,
            }}
            appearance={appearance} />
        </RenderedLayerBoundary>
      </div>
      {error && query && <p role="status">{error}</p>}
      {ids.flatMap((id) => ['Border', 'Background', 'Text'].flatMap((property) => {
        const proposal = values[id]?.[property.toLowerCase() + 'Proposal']
        return proposal && typeof proposal === 'object' && 'primitive' in proposal && typeof proposal.primitive === 'string'
          ? [<p key={id + property} role="status">Proposed token: {borderProposalName(id, property)} → {proposal.primitive}</p>] : []
      }))}
    </>
  },
  copyCode(values) {
    return ids.map((id) => codeDiff(definitionPaths[id], sources[id], replaceValues(sources[id], theme, editsFor(id, values))))
      .filter(Boolean).join('\n')
  },
}
