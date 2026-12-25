import { cn } from '@ui/lib/utils'
import type { ComponentProps, ReactNode } from 'react'

type PageWidth = 'narrow' | 'default' | 'wide' | 'full'

const pageWidthClasses: Record<PageWidth, string> = {
  narrow: 'max-w-2xl',
  default: 'max-w-5xl',
  wide: 'max-w-7xl',
  full: 'w-full',
}

interface PageProps extends ComponentProps<'div'> {
  readonly width?: PageWidth
}

export function Page({ width = 'default', className, ...props }: PageProps) {
  return (
    <div
      className={cn(
        'mx-auto grid w-full min-w-0 grid-cols-1 gap-6',
        pageWidthClasses[width],
        className,
      )}
      {...props}
    />
  )
}

interface PageHeaderProps extends Omit<ComponentProps<'div'>, 'title'> {
  readonly backLink?: ReactNode
  readonly eyebrow?: ReactNode
  readonly title: ReactNode
  readonly description?: ReactNode
  readonly actions?: ReactNode
}

export function PageHeader({
  backLink,
  eyebrow,
  title,
  description,
  actions,
  className,
  ...props
}: PageHeaderProps) {
  const headingBlock = (
    <>
      {backLink ? (
        <div
          data-slot="page-header-back-link"
          className="mb-1 [&_a]:inline-flex [&_a]:items-center [&_a]:gap-1.5 [&_a]:text-xs [&_a]:font-medium [&_a]:text-muted-foreground [&_a]:transition-colors [&_a]:hover:text-foreground [&_svg]:size-3.5"
        >
          {backLink}
        </div>
      ) : null}
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {description ? (
        <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>
      ) : null}
    </>
  )

  return (
    <div
      className={cn(
        actions
          ? 'flex min-w-0 flex-wrap items-end justify-between gap-4'
          : 'grid min-w-0 grid-cols-1 gap-1',
        className,
      )}
      {...props}
    >
      {actions ? (
        <>
          <div className="grid min-w-0 grid-cols-1 gap-1">{headingBlock}</div>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </>
      ) : (
        headingBlock
      )}
    </div>
  )
}

interface PageSectionProps extends Omit<ComponentProps<'section'>, 'title'> {
  readonly title?: ReactNode
  readonly description?: ReactNode
  readonly actions?: ReactNode
}

export function PageSection({
  title,
  description,
  actions,
  children,
  className,
  ...props
}: PageSectionProps) {
  const hasHeading = Boolean(title || description)
  const hasHeader = hasHeading || Boolean(actions)

  const headingBlock = hasHeading ? (
    <div className="grid min-w-0 grid-cols-1 gap-0.5">
      {title ? (
        <h2 className="text-lg font-medium tracking-tight">{title}</h2>
      ) : null}
      {description ? (
        <p className="text-sm text-muted-foreground">{description}</p>
      ) : null}
    </div>
  ) : null

  return (
    <section
      className={cn('grid min-w-0 grid-cols-1 gap-4', className)}
      {...props}
    >
      {hasHeader ? (
        actions ? (
          <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
            {headingBlock}
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          </div>
        ) : (
          headingBlock
        )
      ) : null}
      {children}
    </section>
  )
}

interface PageToolbarProps extends ComponentProps<'div'> {
  readonly stickyOnMobile?: boolean
}

export function PageToolbar({
  stickyOnMobile = false,
  className,
  ...props
}: PageToolbarProps) {
  return (
    <div
      data-slot="page-toolbar"
      className={cn(
        stickyOnMobile ? 'sticky top-2' : 'md:sticky md:top-2',
        'z-20 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border bg-background/90 px-3 py-2.5 shadow-sm backdrop-blur-md',
        className,
      )}
      {...props}
    />
  )
}
