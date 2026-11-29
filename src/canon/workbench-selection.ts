export function workbenchValues(values: Record<string, unknown>, scope?: string): Record<string, unknown> {
  if (!scope) return values
  const scoped = values[scope]
  return scoped && typeof scoped === 'object' ? scoped as Record<string, unknown> : {}
}

export function workbenchName(name: string) {
  return name.replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/([a-z0-9])([A-Z])/g, '$1 $2')
}
