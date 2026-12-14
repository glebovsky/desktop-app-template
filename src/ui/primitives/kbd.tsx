import { cn } from '@ui/lib/utils'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'

export const kbdVariants = cva(
  'pointer-events-none inline-flex min-h-4 shrink-0 items-center justify-center gap-0.5 rounded border font-mono text-[10px] leading-none font-normal tracking-normal tabular-nums select-none',
  {
    variants: {
      variant: {
        default: 'border-border bg-muted px-1.5 py-0.5 text-muted-foreground',
        tooltip:
          'border-background/20 bg-background/15 px-1 py-0.5 text-background/90',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

interface KbdProps
  extends ComponentProps<'kbd'>,
    VariantProps<typeof kbdVariants> {}

export function Kbd({ className, variant, ...props }: KbdProps) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(kbdVariants({ variant }), className)}
      {...props}
    />
  )
}
