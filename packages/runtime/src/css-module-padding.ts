import { posix } from 'node:path'
import ts from 'typescript'

/** Find a direct CSS-module binding. Leave computed classes and shared slots alone. */
export function cssModuleFields(source: string, componentPath: string, range?: { start: number; end: number }) {
  const file = ts.createSourceFile(componentPath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const imports = new Map<string, string>()
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue
    const name = statement.importClause?.name?.text
    const specifier = statement.moduleSpecifier.text
    if (name && /^\.\/[\w.-]+\.module\.css$/.test(specifier)) {
      imports.set(name, posix.join(posix.dirname(componentPath), specifier))
    }
  }

  const fields: { slot: string; path: string; className: string; offset: number }[] = []
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const attributes = node.attributes.properties
      if (!attributes.some(ts.isJsxSpreadAttribute)) {
        const attribute = (name: string) => attributes.find((entry): entry is ts.JsxAttribute =>
          ts.isJsxAttribute(entry) && entry.name.getText(file) === name)?.initializer
        const slot = attribute('data-slot')
        const value = attribute('className')
        const expression = value && ts.isJsxExpression(value) ? value.expression : undefined
        if (slot && ts.isStringLiteral(slot) && expression && ts.isPropertyAccessExpression(expression)
          && ts.isIdentifier(expression.expression) && /^[\w-]+$/.test(expression.name.text) && !attribute('style')) {
          const path = imports.get(expression.expression.text)
          if (path) fields.push({ slot: slot.text, path, className: expression.name.text, offset: node.getStart(file) })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return fields.filter(field => fields.filter(candidate =>
    candidate.slot === field.slot || candidate.path === field.path && candidate.className === field.className).length === 1)
    .filter(field => !range || field.offset >= range.start && field.offset < range.end)
    .map(({ slot, path, className }) => ({ slot, path, className }))
}

/** Bind one plain rule to one padding declaration and its exact source span. */
export function cssModulePadding(source: string, className: string) {
  if (!/^[\w-]+$/.test(className) || source.replace(/\.[\w-]+\s*\{[^{}]*\}/g, '').trim()) return
  const rules = [...source.matchAll(/\.([\w-]+)\s*\{([^{}]*)\}/g)].filter(match => match[1] === className)
  if (rules.length !== 1) return
  const rule = rules[0]
  const declarations = [...rule[2].matchAll(/(?:^|;)\s*(padding(?:-[\w-]+)?)\s*:\s*([^;]+)/g)]
  if (declarations.length !== 1 || declarations[0][1] !== 'padding-inline') return
  const declaration = declarations[0]
  const original = declaration[2].trim()
  if (!/^var\(--[\w-]+\)$/.test(original)) return
  const offset = rule.index + rule[0].indexOf('{') + 1 + declaration.index + declaration[0].lastIndexOf(original)
  return { original, offset }
}
