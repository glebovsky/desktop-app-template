import { cn } from '@ui/lib/utils'
import type { ComponentProps } from 'react'

export function Code({ className, ...props }: ComponentProps<'code'>) {
  return (
    <code
      data-slot="code"
      className={cn(
        'rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground',
        className,
      )}
      {...props}
    />
  )
}
