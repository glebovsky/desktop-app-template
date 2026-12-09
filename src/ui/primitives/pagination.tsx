import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cn } from '@ui/lib/utils'
import { Button, buttonVariants } from '@ui/primitives/button'
import type { VariantProps } from 'class-variance-authority'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MoreHorizontalIcon,
} from 'lucide-react'
import * as React from 'react'

function Pagination({ className, ...props }: React.ComponentProps<'nav'>) {
  return (
    <nav
      aria-label="pagination"
      data-slot="pagination"
      className={cn('mx-auto flex w-full justify-center', className)}
      {...props}
    />
  )
}

function PaginationContent({
  className,
  ...props
}: React.ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="pagination-content"
      className={cn('flex items-center gap-0.5', className)}
      {...props}
    />
  )
}

function PaginationItem({ ...props }: React.ComponentProps<'li'>) {
  return <li data-slot="pagination-item" {...props} />
}

type PaginationLinkProps = {
  isActive?: boolean
  disabled?: boolean
} & Pick<VariantProps<typeof buttonVariants>, 'size'> &
  useRender.ComponentProps<'a'>

function PaginationLink({
  className,
  isActive,
  size = 'icon',
  disabled = false,
  render,
  onClick,
  onKeyDown,
  tabIndex,
  ...props
}: PaginationLinkProps) {
  const isRenderElement = React.isValidElement(render)
  const isNativeButton =
    isRenderElement && (render.type === 'button' || render.type === Button)
  const isCustomComponent = isRenderElement && typeof render.type !== 'string'

  const effectiveRender =
    disabled && isRenderElement
      ? React.cloneElement(
          render as React.ReactElement<Record<string, unknown>>,
          { onClick: undefined, onKeyDown: undefined },
        )
      : render

  const disabledProps: Record<string, unknown> = disabled
    ? isNativeButton
      ? { disabled: true }
      : {
          ...(isCustomComponent ? { disabled: true } : {}),
          'aria-disabled': true,
          tabIndex: -1,
          onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
            event.preventDefault()
          },
          onKeyDown: (event: React.KeyboardEvent<HTMLAnchorElement>) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
            }
          },
        }
    : {}

  return useRender({
    defaultTagName: 'a',
    props: mergeProps<'a'>(
      {
        'aria-current': isActive ? 'page' : undefined,
        className: cn(
          buttonVariants({
            variant: isActive ? 'outline' : 'ghost',
            size,
          }),
          disabled && !isNativeButton && 'pointer-events-none opacity-50',
          className,
        ),
        tabIndex,
        onClick: disabled ? undefined : onClick,
        onKeyDown: disabled ? undefined : onKeyDown,
      },
      {
        ...props,
        ...(isActive ? { 'data-active': 'true' } : {}),
        ...disabledProps,
      } as React.ComponentProps<'a'>,
    ),
    render: effectiveRender,
    state: {
      slot: 'pagination-link',
    },
  })
}

function PaginationPrevious({
  className,
  text = 'Previous',
  ...props
}: PaginationLinkProps & { text?: string }) {
  return (
    <PaginationLink
      aria-label="Go to previous page"
      size="default"
      className={cn('pl-1.5!', className)}
      {...props}
    >
      <ChevronLeftIcon
        aria-hidden="true"
        data-icon="inline-start"
        className="cn-rtl-flip"
      />
      <span className="hidden sm:block">{text}</span>
    </PaginationLink>
  )
}

function PaginationNext({
  className,
  text = 'Next',
  ...props
}: PaginationLinkProps & { text?: string }) {
  return (
    <PaginationLink
      aria-label="Go to next page"
      size="default"
      className={cn('pr-1.5!', className)}
      {...props}
    >
      <span className="hidden sm:block">{text}</span>
      <ChevronRightIcon
        aria-hidden="true"
        data-icon="inline-end"
        className="cn-rtl-flip"
      />
    </PaginationLink>
  )
}

function PaginationEllipsis({
  className,
  ...props
}: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="pagination-ellipsis"
      className={cn(
        "flex size-8 items-center justify-center [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      <MoreHorizontalIcon aria-hidden="true" />
      <span className="sr-only">More pages</span>
    </span>
  )
}

export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  type PaginationLinkProps,
}
