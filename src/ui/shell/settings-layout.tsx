import { cn } from '@ui/lib/utils'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@ui/primitives/item'
import type { ReactNode } from 'react'

type SettingsPageWidth = 'default' | 'full'

interface SettingsPageProps {
  readonly children: ReactNode
  readonly className?: string
  readonly width?: SettingsPageWidth
  readonly centered?: boolean
}

export function SettingsPage({
  children,
  className,
  width = 'default',
  centered = false,
}: SettingsPageProps) {
  return (
    <div className={cn(className)}>
      <div
        className={cn(
          'grid gap-6',
          width === 'full' ? 'w-full' : 'container max-w-2xl',
          centered && 'mx-auto',
        )}
      >
        {children}
      </div>
    </div>
  )
}

interface SettingsPageTitleProps {
  readonly title: ReactNode
  readonly eyebrow?: ReactNode
  readonly className?: string
}

export function SettingsPageTitle({
  title,
  eyebrow,
  className,
}: SettingsPageTitleProps) {
  return (
    <div className={cn('grid gap-1', className)}>
      {eyebrow ? (
        <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p>
      ) : null}
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
    </div>
  )
}

interface SettingsPageSectionProps {
  readonly children: ReactNode
  readonly title?: ReactNode
  readonly description?: ReactNode
  readonly className?: string
}

export function SettingsPageSection({
  children,
  title,
  description,
  className,
}: SettingsPageSectionProps) {
  return (
    <section className={cn('grid gap-4', className)}>
      {title || description ? (
        <div className="grid gap-0.5">
          {title ? (
            <h2 className="text-lg font-medium tracking-tight">{title}</h2>
          ) : null}
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
      ) : null}
      <div className="grid gap-4">{children}</div>
    </section>
  )
}

interface SettingsItemProps {
  readonly title: ReactNode
  readonly description: ReactNode
  readonly action: ReactNode
  readonly className?: string
}

export function SettingsItem({
  title,
  description,
  action,
  className,
}: SettingsItemProps) {
  return (
    <Item variant="outline" className={className}>
      <ItemContent>
        <ItemTitle>{title}</ItemTitle>
        <ItemDescription>{description}</ItemDescription>
      </ItemContent>
      <ItemActions>{action}</ItemActions>
    </Item>
  )
}

export function SettingsItemGroup({
  children,
  className,
}: {
  readonly children: ReactNode
  readonly className?: string
}) {
  return <ItemGroup className={cn('gap-1', className)}>{children}</ItemGroup>
}
