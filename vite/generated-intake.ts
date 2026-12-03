import { z } from 'zod'
import { pinnedText } from './source-approval.ts'

const behavior = z.enum(['search', 'arrow-navigation', 'commit', 'dismiss'])
const name = z.string().min(1)
const contract = z.strictObject({
  id: name,
  components: z.array(z.strictObject({ module: name, exportName: name, behaviors: z.array(behavior) })).min(1),
  tokens: z.array(name).min(1),
  tokenNamespaces: z.array(name).min(1),
  stylingTool: z.enum(['utility-classes', 'css-module']),
  requiredLayers: z.array(name).min(1),
  requiredBehaviors: z.array(behavior).min(1),
})
const manifest = z.strictObject({
  systems: z.array(contract).min(1),
  targets: z.record(name, z.strictObject({ system: name, stylesheets: z.array(name) })),
})
export const generationRule = 'canon.generation.json'

type Acceptance = typeof import('../packages/runtime/src/generation-compliance.ts').acceptGeneratedComponent

export function checkGeneratedIntake(accept: Acceptance, root: string, commit: string, path: string, rules: readonly string[]) {
  if (!rules.includes(generationRule)) return
  const { systems, targets } = manifest.parse(JSON.parse(pinnedText(root, commit, generationRule)))
  const target = Object.hasOwn(targets, path) ? targets[path] : undefined
  if (!target) return
  const matches = systems.filter(system => system.id === target.system)
  if (matches.length !== 1) throw new Error('The generated component needs one approved system contract.')
  if (target.stylesheets.some(file => !file.endsWith('.module.css'))) {
    throw new Error('Generated stylesheets must be CSS modules.')
  }
  const files = Object.fromEntries([path, ...target.stylesheets].map(file => [file, pinnedText(root, commit, file)]))
  accept(matches[0], { files }, systems)
}
