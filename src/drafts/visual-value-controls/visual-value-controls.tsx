import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useFilmFrame } from '@/film/frame'
import { useState, type ComponentProps, type CSSProperties } from 'react'
import { resolveCanonPreviewExample } from '@/design-system/preview-examples'
import { cn } from '@/lib/utils'
import { workspaceInputProps } from '@/canon/workspace-input'

type PreviewProps = Pick<ComponentProps<typeof Button>, 'variant' | 'size'> & {
  state?: string
  target?: 'Button' | 'Input' | 'Card'
  appearance?: Partial<Record<'Button' | 'Input' | 'Card', { style?: CSSProperties; className?: string }>>
}

export function VisualValueControls({ variant, size, state, target, appearance }: PreviewProps = {}) {
  const film = useFilmFrame()
  const [saved, setSaved] = useState(false)
  const isSaved = film ? (film.values.progress ?? 0) > 0.5 : saved
  const actionLabel = isSaved ? 'Saved' : 'Save name'
  const example = resolveCanonPreviewExample('Button', { variant: variant ?? undefined, size: size ?? undefined })?.({ saved: isSaved })

  return (
    <div className="grid h-full w-full place-items-center">
      <form
        className={cn("grid w-80 gap-4 rounded-[calc(var(--spacing)*6)] bg-card p-6 text-card-foreground shadow-floating", appearance?.Card?.className)}
        style={appearance?.Card?.style}
        onSubmit={(event) => {
          event.preventDefault()
          setSaved((value) => !value)
        }}
      >
        <header className="grid gap-2">
          <h2 className="text-sm font-medium">Workspace details</h2>
          <p className="text-xs text-muted-foreground">Set the name your team sees.</p>
        </header>
        <div className="grid gap-2">
          <label htmlFor="visual-controls-workspace" className="text-xs font-medium">Workspace name</label>
          <Input {...workspaceInputProps} {...appearance?.Input}
            disabled={target === 'Input' && state === 'disabled'}
            aria-invalid={target === 'Input' && state === 'aria-invalid'} />
        </div>
        <footer className="flex justify-end">
          <Button {...appearance?.Button} data-slot="trigger" type="submit" variant={variant} size={size}
            aria-label={example?.accessibleLabel}
            disabled={target === 'Button' && state === 'disabled'}
            aria-invalid={target === 'Button' && state === 'aria-invalid'}>
            {example ? example.children : actionLabel}
          </Button>
        </footer>
      </form>
    </div>
  )
}
