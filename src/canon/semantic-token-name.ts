export function borderProposalName(component: string, property = 'Border') {
  return `--color-${component.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${property.toLowerCase()}`
}
