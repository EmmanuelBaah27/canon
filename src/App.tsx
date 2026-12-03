import { Toaster } from 'sonner'
import { SmallCheckIcon } from '@/components/ui/icons'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useEverything } from '@/specimens'
import { Gallery } from '@/lab/gallery'
import { useEffect, type CSSProperties } from 'react'
import { isTypingTarget, useRoute, useTheme } from '@/lab/hooks'
import { SpecimenPage } from '@/lab/specimen-page'
import { Styles } from '@/lab/styles'

export default function App() {
  const route = useRoute()
  const specimens = useEverything()
  const { dark, toggle } = useTheme()
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key.toLowerCase() !== 't' || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
      event.preventDefault()
      toggle()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [toggle])
  const specimen = route.page === 'specimen' ? specimens.find((item) => item.slug === route.slug) : undefined
  return <TooltipProvider delayDuration={400}>
    {specimen ? <SpecimenPage specimen={specimen} /> : route.page === 'styles' ? <Styles /> : <Gallery />}
    <Toaster position="top-center" theme={dark ? 'dark' : 'light'} icons={{ success: <SmallCheckIcon aria-hidden="true" /> }}
      style={{
        '--normal-bg': 'var(--color-popover)',
        '--normal-text': 'var(--color-popover-foreground)',
        '--normal-border': 'var(--color-border)',
        '--border-radius': 'var(--radius-shell)',
      } as CSSProperties} />
  </TooltipProvider>
}
