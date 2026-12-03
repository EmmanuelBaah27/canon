import { readFileSync } from 'node:fs'
import { createServer } from 'vite'
import { z } from 'zod'

const behavior = z.enum(['search', 'arrow-navigation', 'commit', 'dismiss'])
const system = z.strictObject({
  id: z.string().min(1),
  components: z.array(z.strictObject({
    module: z.string().min(1), exportName: z.string().min(1), behaviors: z.array(behavior),
  })).min(1),
  tokens: z.array(z.string().min(1)).min(1),
  tokenNamespaces: z.array(z.string().min(1)).min(1),
  stylingTool: z.enum(['utility-classes', 'css-module']),
  requiredLayers: z.array(z.string().min(1)).min(1),
  requiredBehaviors: z.array(behavior).min(1),
})
const artifact = z.strictObject({ files: z.record(z.string(), z.string()) })
const [systemsPath, systemId, artifactPath] = process.argv.slice(2)

try {
  if (!systemsPath || !systemId || !artifactPath || process.argv.length !== 5) {
    throw new Error('Usage: pnpm check:generated <approved-systems.json> <system-id> <artifact.json>')
  }
  const systems = z.array(system).min(1).parse(JSON.parse(readFileSync(systemsPath, 'utf8')))
  if (new Set(systems.map(({ id }) => id)).size !== systems.length) throw new Error('Approved system IDs must be unique.')
  const activeSystem = systems.find(({ id }) => id === systemId)
  if (!activeSystem) throw new Error(`No approved generation contract for ${systemId}.`)
  const candidate = artifact.parse(JSON.parse(readFileSync(artifactPath, 'utf8')))
  const server = await createServer({ configFile: false, logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null } })
  try {
    const { acceptGeneratedComponent } = await server.ssrLoadModule('/packages/runtime/src/generation-compliance.ts')
    acceptGeneratedComponent(activeSystem, candidate, systems)
    process.stdout.write(JSON.stringify({ accepted: true, system: systemId, files: Object.keys(candidate.files) }) + '\n')
  } finally {
    await server.close()
  }
} catch (error) {
  process.stderr.write((error instanceof Error ? error.message : 'Generated component check failed.') + '\n')
  process.exitCode = 1
}
