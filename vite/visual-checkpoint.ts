import type { Plugin } from 'vite'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { discover, draftPath, paths, replaceValues } from '../src/canon/visual-source.ts'

export function visualCheckpoint(): Plugin {
  return {
    name: 'canon-visual-checkpoint',
    apply: 'serve',
    enforce: 'pre',
    transform(source, id) {
      const [path, query] = id.split('?')
      const keptPath = draftPath.replace('/drafts/', '/specimens/')
      const previewPath = path.endsWith('/' + keptPath) || (path.endsWith('/src/index.css') && !existsSync(resolve(import.meta.dirname, '..', draftPath)))
        ? keptPath : draftPath
      const definitions = { ...paths, Card: previewPath }
      if (path.endsWith('/src/index.css') && !query) {
        const candidates = new Set<string>()
        for (const file of Object.values(definitions)) {
          const definition = resolve(import.meta.dirname, '..', file)
          if (!existsSync(definition)) continue
          this.addWatchFile(definition)
          for (const slot of discover(readFileSync(definition, 'utf8'), source)) {
            for (const value of slot.choices) candidates.add(value)
            if (slot.borderOff) candidates.add(slot.borderOff.trim())
            for (const color of slot.colorChoices) {
              for (let opacity = 0; opacity <= 100; opacity += 5) candidates.add(`${color}/${opacity}`)
            }
          }
        }
        return source + `\n@source inline("${[...candidates].join(' ')}");\n`
      }
      const params = new URLSearchParams(query)
      if (!params.has('visual')) return
      for (const [layer, file] of Object.entries(definitions)) {
        if (!path.endsWith('/' + file)) continue
        const layerEdits = Object.fromEntries([...params].flatMap(([key, value]) =>
          key.startsWith(layer + '/') ? [[key.slice(layer.length + 1), value]] : []))
        if (Object.keys(layerEdits).length) {
          const css = readFileSync(resolve(import.meta.dirname, '../src/index.css'), 'utf8')
          source = replaceValues(source, css, layerEdits)
        }
      }
      if (path.endsWith('/' + previewPath)) {
        const suffix = '?' + params.toString()
        source = source
          .replace('@/components/ui/button', '/src/components/ui/button.tsx' + suffix)
          .replace('@/components/ui/input', '/src/components/ui/input.tsx' + suffix)
      }
      return source
    },
  }
}
