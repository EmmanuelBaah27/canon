import * as ts from 'typescript'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

type Behavior = 'search' | 'arrow-navigation' | 'commit' | 'dismiss'
type ComponentContract = { module: string; exportName: string; behaviors: readonly Behavior[] }

export type ApprovedGenerationSystem = {
  id: string
  components: readonly ComponentContract[]
  tokens: readonly string[]
  tokenNamespaces: readonly string[]
  stylingTool: 'utility-classes' | 'css-module'
  requiredLayers: readonly string[]
  requiredBehaviors: readonly Behavior[]
}
export type GeneratedComponentArtifact = { files: Readonly<Record<string, string>> }
export type GenerationIssue = { code: string; message: string }
type Imported = { module: string; imported: string }

function inspectTypescript(path: string, source: string) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const imports = new Map<string, Imported>()
  const cssModules = new Set<string>()
  const rendered: Imported[] = []
  const layers = new Set<string>()
  const classTokens = new Set<string>()
  let utilityClasses = false
  let cssModule = false
  let rawControl = false
  const dynamicModules: string[] = []
  for (const statement of file.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const module = statement.moduleSpecifier.text
      const clause = statement.importClause
      if (/\.css$/.test(module) && clause?.name) cssModules.add(clause.name.text)
      if (clause?.name) imports.set(clause.name.text, { module, imported: 'default' })
      const bindings = clause?.namedBindings
      if (bindings && ts.isNamedImports(bindings)) for (const element of bindings.elements) {
        imports.set(element.name.text, { module, imported: element.propertyName?.text ?? element.name.text })
      }
      if (bindings && ts.isNamespaceImport(bindings)) imports.set(bindings.name.text, { module, imported: '*' })
    }
    if (ts.isExportDeclaration(statement) && statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)) dynamicModules.push(statement.moduleSpecifier.text)
  }
  const rootIdentifier = (tag: ts.JsxTagNameExpression): string | undefined => {
    if (ts.isIdentifier(tag)) return tag.text
    if (ts.isPropertyAccessExpression(tag)) {
      let expression: ts.Expression = tag.expression
      while (ts.isPropertyAccessExpression(expression)) expression = expression.expression
      return ts.isIdentifier(expression) ? expression.text : undefined
    }
  }
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(node.arguments[0])) dynamicModules.push(node.arguments[0].text)
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const root = rootIdentifier(node.tagName)
      if (root && imports.has(root)) rendered.push(imports.get(root)!)
      if (root && ['input', 'select', 'button'].includes(root)) rawControl = true
      for (const attribute of node.attributes.properties) if (ts.isJsxAttribute(attribute)) {
        const name = attribute.name.getText(file)
        const value = attribute.initializer
        if ((name === 'data-slot' || name === 'data-state') && value && ts.isStringLiteral(value)) layers.add(`${name === 'data-slot' ? 'slot' : 'state'}:${value.text}`)
        if (name === 'className' && value && ts.isStringLiteral(value)) {
          utilityClasses = true
          value.text.split(/\s+/).filter(Boolean).forEach((token) => classTokens.add(token))
        }
        if (name === 'className' && value && ts.isJsxExpression(value) && value.expression && ts.isPropertyAccessExpression(value.expression)) {
          const owner = value.expression.expression
          if (ts.isIdentifier(owner) && cssModules.has(owner.text)) cssModule = true
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  const diagnostics = (file as unknown as { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics
  return { imports, rendered, layers, classTokens, utilityClasses, cssModule, rawControl, dynamicModules, syntaxValid: diagnostics.length === 0 }
}

function cssEvidence(source: string) {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '')
  return new Set([...clean.matchAll(/var\((--[\w-]+)\)/g)].map((match) => match[1]))
}

export function verifyGeneratedComponent(system: ApprovedGenerationSystem, artifact: GeneratedComponentArtifact,
  knownSystems: readonly ApprovedGenerationSystem[]): GenerationIssue[] {
  const issues: GenerationIssue[] = []
  const inspected = Object.entries(artifact.files).filter(([path]) => /\.[cm]?[jt]sx?$/.test(path)).map(([path, source]) => inspectTypescript(path, source))
  const rendered = inspected.flatMap(({ rendered }) => rendered)
  const knownComponents = knownSystems.flatMap(({ components }) => components)
  const approvedRendered = rendered.filter((entry) => system.components.some((component) =>
    component.module === entry.module && (component.exportName === entry.imported || entry.imported === '*')))
  for (const entry of rendered) if (!system.components.some(({ module, exportName }) => module === entry.module &&
    (exportName === entry.imported || entry.imported === '*'))) issues.push({ code: 'foreign-component', message: `${entry.module} is not an approved rendered component for this design system.` })
  for (const module of inspected.flatMap(({ dynamicModules }) => dynamicModules)) if (knownComponents.some((component) => component.module === module) &&
    !system.components.some((component) => component.module === module)) issues.push({ code: 'foreign-component', message: `${module} belongs to another approved design system.` })
  if (!approvedRendered.length) issues.push({ code: 'missing-component-reuse', message: 'No approved source component is rendered.' })
  if (inspected.some(({ rawControl }) => rawControl)) issues.push({ code: 'component-bypass', message: 'A raw control bypasses the approved component.' })
  const relativeCode = inspected.flatMap(({ imports, dynamicModules }) => [...imports.values()].map(({ module }) => module).concat(dynamicModules))
    .filter((module) => module.startsWith('.') && !/\.css$/.test(module))
  if (relativeCode.length) issues.push({ code: 'unproven-local-barrel', message: `Local code import ${relativeCode[0]} has no approved source identity.` })
  if (inspected.some(({ syntaxValid }) => !syntaxValid)) issues.push({ code: 'syntax-error', message: 'Generated TypeScript contains a syntax error.' })

  const usedTokens = new Set(inspected.flatMap(({ classTokens }) => [...classTokens]))
  for (const [path, source] of Object.entries(artifact.files)) if (path.endsWith('.css')) for (const token of cssEvidence(source)) usedTokens.add(token)
  const knownNamespaces = knownSystems.flatMap(({ tokenNamespaces }) => tokenNamespaces)
  for (const token of usedTokens) if (knownNamespaces.some((namespace) => token.includes(namespace)) && !system.tokens.includes(token)) {
    issues.push({ code: knownSystems.some((candidate) => candidate !== system && candidate.tokens.includes(token)) ? 'foreign-token' : 'unapproved-token',
      message: `${token} is not an exact approved token for ${system.id}.` })
  }
  if (!system.tokens.some((token) => usedTokens.has(token))) issues.push({ code: 'missing-token', message: 'No exact approved system token is used.' })
  const layers = new Set(inspected.flatMap(({ layers }) => [...layers]))
  for (const layer of system.requiredLayers) if (!layers.has(layer)) issues.push({ code: 'missing-layer', message: `Missing required ${layer} layer.` })
  const behaviors = new Set(approvedRendered.flatMap((entry) => system.components.find((component) =>
    component.module === entry.module && (component.exportName === entry.imported || entry.imported === '*'))?.behaviors ?? []))
  for (const behavior of system.requiredBehaviors) if (!behaviors.has(behavior)) issues.push({ code: 'missing-behavior', message: `Approved component evidence does not prove ${behavior}.` })
  if (system.stylingTool === 'utility-classes' && !inspected.some(({ utilityClasses }) => utilityClasses)) issues.push({ code: 'missing-styling-tool', message: 'No rendered utility class evidence.' })
  if (system.stylingTool === 'css-module' && !inspected.some(({ cssModule }) => cssModule)) issues.push({ code: 'missing-styling-tool', message: 'No rendered CSS module evidence.' })
  return issues
}

export function lintGeneratedArtifact(artifact: GeneratedComponentArtifact) {
  const directory = mkdtempSync(join(tmpdir(), 'canon-generated-lint-'))
  try {
    const files: string[] = []
    for (const [path, source] of Object.entries(artifact.files)) {
      if (!/^[\w./-]+$/.test(path) || path.split('/').some((part) => !part || part === '.' || part === '..')) throw new Error('Generated file path is unsafe.')
      if (!/\.[cm]?[jt]sx?$/.test(path)) continue
      const target = resolve(directory, path)
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, source, { mode: 0o600 })
      files.push(target)
    }
    if (!files.length) return { passed: false, output: 'No generated TypeScript or TSX files to lint.' }
    try {
      execFileSync('pnpm', ['exec', 'oxlint', '--deny-warnings', ...files], { cwd: process.cwd(), encoding: 'utf8', stdio: 'pipe' })
      return { passed: true, output: 'Oxlint passed.' }
    } catch (cause) {
      const error = cause as { stdout?: string; stderr?: string }
      return { passed: false, output: (error.stdout || error.stderr || 'Oxlint failed.').trim() }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

export function acceptGeneratedComponent(system: ApprovedGenerationSystem, artifact: GeneratedComponentArtifact,
  knownSystems: readonly ApprovedGenerationSystem[]) {
  const issues = verifyGeneratedComponent(system, artifact, knownSystems)
  const lint = lintGeneratedArtifact(artifact)
  if (!lint.passed) issues.push({ code: 'lint-failed', message: lint.output })
  if (issues.length) throw new Error(issues.map(({ code, message }) => `${code}: ${message}`).join('\n'))
  return artifact
}

export function stageExactGeneratedEdit(files: Readonly<Record<string, string>>, path: string, before: string, after: string) {
  const source = files[path]
  if (source === undefined) throw new Error(`Generated source is missing ${path}.`)
  const first = source.indexOf(before)
  if (first < 0 || source.indexOf(before, first + before.length) >= 0) throw new Error('The generated edit must identify one exact source value.')
  const edited = source.slice(0, first) + after + source.slice(first + before.length)
  return { files: { ...files, [path]: edited }, diff: `--- a/${path}\n+++ b/${path}\n@@\n- ${before}\n+ ${after}\n` }
}
