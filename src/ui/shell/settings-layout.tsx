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

import { Page, PageHeader, PageSection } from './page-layout'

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
  centered = true,
}: SettingsPageProps) {
  return (
    <div className={cn(className)}>
      <Page
        width={width === 'full' ? 'full' : 'narrow'}
        className={cn(!centered && 'mx-0')}
      >
        {children}
      </Page>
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
  return <PageHeader title={title} eyebrow={eyebrow} className={className} />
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
    <PageSection title={title} description={description} className={className}>
      {children}
    </PageSection>
  )
}

type SettingsItemLayout = 'default' | 'stacked'

interface SettingsItemProps {
  readonly title: ReactNode
  readonly description: ReactNode
  readonly action: ReactNode
  readonly layout?: SettingsItemLayout
  readonly className?: string
}

export function SettingsItem({
  title,
  description,
  action,
  layout = 'default',
  className,
}: SettingsItemProps) {
  return (
    <Item
      variant="outline"
      className={cn(
        'flex-col bg-card text-card-foreground',
        layout === 'stacked'
          ? 'items-stretch gap-2.5 sm:gap-3'
          : 'items-start gap-2.5 sm:flex-row sm:items-center sm:gap-x-12',
        className,
      )}
    >
      <ItemContent className="min-w-0">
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
  return (
    <ItemGroup
      data-settings-group=""
      className={cn(
        'gap-0 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card text-card-foreground has-data-[size=sm]:gap-0 has-data-[size=xs]:gap-0 *:data-[slot=item]:rounded-none *:data-[slot=item]:border-x-0 *:data-[slot=item]:border-t-0 *:data-[slot=item]:last:border-b-0',
        className,
      )}
    >
      {children}
    </ItemGroup>
  )
}
