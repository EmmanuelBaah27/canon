import type { ComponentType } from 'react'
import type { PreviewAxis } from '../../packages/runtime/src/preview-axis'
import type { VisualControl } from './visual-source'
import type { RenderedLayer } from './rendered-layers'
import type { WorkbenchLayer } from './workbench-layers'

export type LocalWorkbenchChoices = Record<string, Record<string, string>>
export type LocalWorkbenchValues = Record<string, Record<string, unknown>>

export type LocalWorkbenchDefinition = {
  rootId: string
  layers: WorkbenchLayer[]
  revisions?: { ids: string[]; label: string }

  describe: (id: string, choices: Record<string, string>, context: { dark: boolean; medium: boolean; revision?: string }) => {
    axes: PreviewAxis[]
    properties: VisualControl[]
    editor?: WorkbenchLayer['editor']
  }
  Preview: ComponentType<{
    layerId: string; revision?: string; onSelectLayer: (id: string) => void; onRenderedLayers: (layers: RenderedLayer[]) => void; choices: LocalWorkbenchChoices; values: LocalWorkbenchValues
  }>
  copyCode?: (values: LocalWorkbenchValues) => string
}
