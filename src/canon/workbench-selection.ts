export function workbenchValues(values: Record<string, unknown>, scope?: string): Record<string, unknown> {
  if (!scope) return values
  const scoped = values[scope]
  return scoped && typeof scoped === 'object' ? scoped as Record<string, unknown> : {}
}
