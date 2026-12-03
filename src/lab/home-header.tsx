import type { ReactNode } from 'react'
import { ThemeToggle } from './chrome'
import { HomePicker } from './home-picker'

export function HomeHeader({ page, connected, children, actions }: {
  page: 'components' | 'styles'
  connected: boolean
  children?: ReactNode
  actions: ReactNode
}) {
  return (
    <header className="flex h-16 w-full items-center gap-4 px-4 sm:px-8">
      <h1 className="text-base-semibold">Canon</h1>
      {connected && <HomePicker value={page} />}
      {children}
      <div className="ml-auto flex items-center gap-2">
        {actions}
        <ThemeToggle />
      </div>
    </header>
  )
}
