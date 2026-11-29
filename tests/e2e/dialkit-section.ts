import type { Locator, Page } from 'playwright/test'

export function dialSection(scope: Page | Locator, name: string) {
  return scope.getByRole('heading', { name, exact: true }).locator('../..')
}
