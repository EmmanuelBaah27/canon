import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { run as checkTokens } from './tokens.mjs'

const require = createRequire(new URL('../packages/repository/package.json', import.meta.url))
const ts = require('typescript')
const policyPath = 'scripts/design-policy.json'
const uiPath = /^src\/(?:App\.tsx$|index\.css$|(?:lab|canon|components\/ui)\/.*\.(?:[jt]sx?|css)$)/
const sharedControls = new Map([['button', 'Button'], ['input', 'Input']])
const knownKeywords = /^(?:transparent|currentColor|current|inherit|initial|unset|revert|none|auto|normal|fit-content|max-content|min-content)$/i
const visualProperty = /^(?:color|background(?:-color)?|border(?:-(?:color|width|radius))?|padding(?:-[\w-]+)?|margin(?:-[\w-]+)?|(?:row-|column-)?gap|(?:min-|max-)?(?:width|height)|font(?:-[\w-]+)?|line-height|letter-spacing|box-shadow|text-shadow|opacity|(?:transition|animation)-duration|fill|stroke(?:-width)?)$/
const literal = /#[a-f\d]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|hwb|lab|lch)\s*\(|-?\d*\.?\d+(?:(?:px|r?em|pt|vh|vw|dvh|dvw|ms|s)\b|%)/i
const namedUtility = /^(bg|text|border|ring|fill|stroke|rounded|shadow|font|duration|gap|p[trblxy]?|m[trblxy]?|(?:min-|max-)?[hw]|size)-([\w.-]+)(?:\/[^\s]+)?$/
const structuralValue = /^(?:\d+(?:\.\d+)?|auto|full|screen|svh|dvh|lvh|svw|dvw|lvw|fit|min|max|none|px|prose|initial|inherit|current|transparent)$/
const textKeyword = /^(?:left|right|center|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)$/
const nonColorUtility = /^(?:bg-(?:cover|contain|top|bottom|left|right|center|fixed|local|scroll|(?:no-)?repeat(?:-[xy]|-round|-space)?|none|clip-(?:border|padding|content|text)|origin-(?:border|padding|content))|border-(?:solid|dashed|dotted|double|hidden|collapse|separate)|ring-inset|shadow-none)$/

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
}

function changedLines(base, path) {
  const patch = git('diff', '--no-ext-diff', '--unified=0', base, '--', path)
  const ranges = [...patch.matchAll(/^@@ [^+]+\+(\d+)(?:,(\d+))? @@/gm)]
  return (line) => ranges.some(([, start, count]) => line >= +start && line < +start + +(count ?? 1))
}

function names(source) {
  return new Set([...source.matchAll(/(--[a-z][\w-]*)\s*:/gi)].map((match) => match[1]))
}

function utilityOf(value) {
  let depth = 0
  let start = 0
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '[' || value[i] === '(') depth++
    if (value[i] === ']' || value[i] === ')') depth--
    if (value[i] === ':' && depth === 0) start = i + 1
  }
  return value.slice(start).replace(/^[-!]+|!$/g, '')
}

function inspect(path, source, changed, theme, defaults) {
  const findings = []
  const vars = new Set([...theme, ...defaults, ...names(source)])
  const report = (line, rule, value) => {
    if (!changed(line)) return
    const fingerprint = createHash('sha256').update(JSON.stringify([path, line, rule, value, source.split('\n')[line - 1].trim()])).digest('hex')
    findings.push({ path, line, rule, value, fingerprint })
  }
  function checkVars(line, value) {
    for (const [, name] of value.matchAll(/(?:var\(\s*|\(\s*)(--[\w-]+)/g)) {
      if (!vars.has(name) && !/^--(?:radix|dial)-/.test(name)) report(line, 'unknown-token', name)
    }
  }
  function checkClass(line, text) {
    const startLine = line
    for (const match of text.matchAll(/\S+/g)) {
      const item = match[0]
      line = startLine + text.slice(0, match.index).split('\n').length - 1
      const utility = utilityOf(item)
      checkVars(line, utility)
      const arbitrary = /^(?:bg|text|border|ring(?:-offset)?|fill|stroke|rounded|shadow|font|duration|gap|p[trblxy]?|m[trblxy]?|(?:min-|max-)?[hw]|size|opacity)-\[(.+)\]$/.exec(utility)
      if (arbitrary) {
        const value = arbitrary[1].replaceAll('_', ' ')
        if (literal.test(value) || (!value.includes('var(') && !knownKeywords.test(value))) report(line, 'raw-visual', item)
        continue
      }
      const group = namedUtility.exec(utility)
      if (!group || nonColorUtility.test(utility)) continue
      const [, prefix, value] = group
      if (structuralValue.test(value) || (prefix === 'text' && textKeyword.test(value))) continue
      const types = {
        bg: ['color'], text: ['color', 'text'], border: ['color'], ring: ['color'], fill: ['color'], stroke: ['color'],
        rounded: ['radius'], shadow: ['shadow'], font: ['font', 'font-weight'], duration: ['transition-duration'],
      }[prefix] ?? ['spacing', 'container']
      if (!types.some((kind) => theme.has(`--${kind}-${value}`) || (kind !== 'color' && defaults.has(`--${kind}-${value}`)))) {
        report(line, 'unknown-token', item)
      }
    }
  }
  if (path.endsWith('.css')) {
    const visible = source.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
    for (const match of visible.matchAll(/(?:^|[;{\n])\s*([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)) {
      const [, property, value] = match
      const line = source.slice(0, match.index + match[0].indexOf(property)).split('\n').length
      checkVars(line, value)
      if (!visualProperty.test(property) && !(property.startsWith('--') && path !== 'src/index.css')) continue
      const plain = value.trim()
      const rawColor = /^(?:color|background-color|border-color|fill|stroke)$/.test(property) && /^[a-z]+$/i.test(plain) && !knownKeywords.test(plain)
      if ((literal.test(plain) || rawColor) && !/^0(?:px|rem|s)?$/.test(plain)) report(line, 'raw-visual', plain)
    }
    return findings
  }
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const lineOf = (node) => tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1
  const constants = new Map()
  function collect(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.parent.flags & ts.NodeFlags.Const) {
      constants.set(node.name.text, constants.has(node.name.text) ? undefined : node.initializer)
    }
    ts.forEachChild(node, collect)
  }
  collect(tree)
  function classText(node) {
    if (ts.isStringLiteralLike(node)) checkClass(lineOf(node), node.text)
    if (ts.isTemplateExpression(node)) {
      checkClass(lineOf(node.head), node.head.text)
      for (const span of node.templateSpans) checkClass(lineOf(span.literal), span.literal.text)
    }
  }
  function scanClasses(node, seen = new Set()) {
    if (seen.has(node)) return
    seen.add(node)
    if (ts.isIdentifier(node)) {
      const binding = constants.get(node.text)
      if (binding) scanClasses(binding, seen)
      return
    }
    classText(node)
    ts.forEachChild(node, (child) => scanClasses(child, seen))
  }
  function resolveStyle(node, seen = new Set()) {
    while (node && !seen.has(node)) {
      seen.add(node)
      if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) ||
          ts.isTypeAssertionExpression(node) || ts.isSatisfiesExpression(node) ||
          ts.isNonNullExpression(node)) {
        node = node.expression
      } else if (ts.isIdentifier(node)) {
        node = constants.get(node.text)
      } else {
        return ts.isObjectLiteralExpression(node) ? node : undefined
      }
    }
  }
  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(tree)
      if (sharedControls.has(tag) && path !== `src/components/ui/${tag}.tsx`) {
        report(lineOf(node), 'shared-control', `<${tag}> → ${sharedControls.get(tag)}`)
      }
    }
    if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText(tree)
      if (name === 'className') scanClasses(node.initializer)
      if (name === 'style' && ts.isJsxExpression(node.initializer) && node.initializer.expression) {
        const style = resolveStyle(node.initializer.expression)
        if (!style) return
        for (const prop of style.properties) {
          if (!ts.isPropertyAssignment(prop)) continue
          const property = prop.name.getText(tree).replace(/^['"]|['"]$/g, '').replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())
          const value = prop.initializer
          if (!visualProperty.test(property) && !property.startsWith('--')) continue
          if (ts.isStringLiteralLike(value)) {
            checkVars(lineOf(value), value.text)
            if (literal.test(value.text) || (!knownKeywords.test(value.text) && !value.text.includes('var('))) report(lineOf(value), 'raw-visual', value.text)
          } else if (ts.isNumericLiteral(value) && Number(value.text) !== 0 || ts.isPrefixUnaryExpression(value) && ts.isNumericLiteral(value.operand)) {
            report(lineOf(value), 'raw-visual', value.getText(tree))
          }
        }
      }
    }
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'cva') scanClasses(node)
    ts.forEachChild(node, visit)
  }
  visit(tree)
  return findings
}

if (existsSync('design-systems/canon/canon.resolver.json')) {
  const tokens = checkTokens(process.cwd(), { check: true })
  for (const error of tokens.errors) console.error(`design-systems/canon [tokens] ${error}`)
  if (tokens.stale.length) console.error(`Out of date: ${tokens.stale.join(', ')}. Run \`pnpm lab tokens\` and commit the result. Edit design-systems/canon, not the generated files.`)
  if (!tokens.ok) process.exitCode = 1
}

try {
  const argument = process.argv[2]
  const mergeBase = argument === '--before-build'
    ? spawnSync('git', ['merge-base', 'origin/main', 'HEAD'], { encoding: 'utf8' })
    : undefined
  const base = argument === '--before-build'
    ? (mergeBase.status === 0 ? mergeBase.stdout.trim() : 'HEAD')
    : (argument ?? 'HEAD')
  const ref = git('rev-parse', '--verify', `${base}^{commit}`).trim()
  const theme = names(readFileSync('src/index.css', 'utf8'))
  const defaults = names(readFileSync(createRequire(import.meta.url).resolve('tailwindcss/theme.css'), 'utf8'))
  // Read approved exceptions from the baseline so the PR cannot approve itself.
  const hasPolicy = git('ls-tree', '--name-only', ref, '--', policyPath).trim() !== ''
  const policy = hasPolicy ? JSON.parse(git('show', `${ref}:${policyPath}`)) : { exceptions: [] }
  const exceptions = new Set(policy.exceptions.filter((entry) => typeof entry.ownerApproval === 'string' && entry.ownerApproval.trim()).map((entry) => entry.fingerprint))
  const tracked = git('diff', '--name-only', '--diff-filter=ACMRT', '-z', ref).split('\0').filter(Boolean)
  const untracked = new Set(git('ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean))
  const files = [...new Set([...tracked, ...untracked])].filter((path) => uiPath.test(path) && !/\.(?:test|spec)\.[jt]sx?$/.test(path) && existsSync(path))
  const violations = files.flatMap((path) => inspect(path, readFileSync(path, 'utf8'), untracked.has(path) ? () => true : changedLines(ref, path), theme, defaults))
    .filter(({ fingerprint }) => !exceptions.has(fingerprint))
  for (const { path, line, rule, value, fingerprint } of violations) console.error(`${path}:${line} [${rule}] ${value} (${fingerprint})`)
  if (violations.length) process.exitCode = 1
  else if (!process.exitCode) console.log(`Design verification passed (${files.length} changed interface files).`)
} catch (error) {
  console.error(`Design verification could not run: ${error.message}`)
  process.exitCode = 1
}
