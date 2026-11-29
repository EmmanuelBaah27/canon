import type { ComponentType } from 'react'
import type { PreviewAxis } from '../../packages/runtime/src/preview-axis'
import type { VisualControl } from './visual-source'
import type { WorkbenchLayer } from './workbench-layers'

export type LocalWorkbenchChoices = Record<string, Record<string, string>>
export type LocalWorkbenchValues = Record<string, Record<string, unknown>>

export type LocalWorkbenchDefinition = {
  layers: WorkbenchLayer[]
  describe: (id: string, choices: Record<string, string>, context: { dark: boolean; medium: boolean }) => {
    axes: PreviewAxis[]
    properties: VisualControl[]
    editor?: WorkbenchLayer['editor']
  }
  Preview: ComponentType<{
    layerId: string; onSelectLayer: (id: string) => void; choices: LocalWorkbenchChoices; values: LocalWorkbenchValues
  }>
  copyCode?: (values: LocalWorkbenchValues) => string
}
