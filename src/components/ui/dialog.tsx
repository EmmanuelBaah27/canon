import * as React from 'react'
import { XIcon } from '@/components/ui/icons'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogClose = DialogPrimitive.Close

function DialogContent({ className, children, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background/70 backdrop-blur-xs data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn('fixed top-(--spacing-dialog-top) left-1/2 z-50 flex w-[min(92vw,var(--spacing-dialog-max))] -translate-x-1/2 flex-col rounded-(--radius-shell) bg-popover text-popover-foreground shadow-window outline-none', className)}
        {...props}
      >
        {children}
        <DialogPrimitive.Close aria-label="Close" className="absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-shape-control text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-focus-ring/50">
          <XIcon />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn('font-medium', className)} {...props} />
}
function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn('text-sm text-muted-foreground', className)} {...props} />
}

/** Title and description. Leaves room on the right for the close button. */
function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="dialog-header" className={cn('flex shrink-0 flex-col gap-1 px-5 pt-5 pr-12', className)} {...props} />
}

/** The dialog's content. Scrolls when the dialog is taller than the viewport. */
function DialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="dialog-body" className={cn('flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pt-4 pb-5', className)} {...props} />
}

/** Actions, right-aligned. Put secondary actions first and the primary action last. */
function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="dialog-footer" className={cn('flex shrink-0 flex-wrap items-center justify-end gap-2 px-5 pb-5 [[data-slot=dialog-header]+&]:pt-5', className)} {...props} />
}

export { Dialog, DialogTrigger, DialogClose, DialogContent, DialogHeader, DialogBody, DialogFooter, DialogTitle, DialogDescription }
