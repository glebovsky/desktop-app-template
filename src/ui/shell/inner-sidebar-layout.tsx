import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cn } from '@ui/lib/utils'
import {
  SidebarGroupLabel,
  sidebarMenuButtonVariants,
} from '@ui/primitives/sidebar'
import type { VariantProps } from 'class-variance-authority'
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type Ref,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

export type InnerSidebarSide = 'left' | 'right'
export type InnerSidebarContentWidth = 'narrow' | 'default' | 'wide' | 'full'

export const INNER_SIDEBAR_CONTENT_SCROLL_RESTORATION_ID =
  'inner-sidebar-content'

const contentWidthClasses: Record<InnerSidebarContentWidth, string> = {
  narrow: 'max-w-2xl',
  default: 'max-w-5xl',
  wide: 'max-w-7xl',
  full: 'w-full',
}

export interface InnerSidebarLayoutProps extends ComponentProps<'div'> {
  readonly children: ReactNode
}

/**
 * Full-bleed split layout supporting an optional left `InnerSidebar`, an
 * `InnerSidebarContent` or `InnerSidebarPane` main region, and an optional
 * right `InnerSidebar`.
 *
 * Coordinates natively with `AppShell` via `src/theme/adapters/shadcn.css`: on
 * desktop (`lg+`), sidebars are separated from the main pane by a 1px
 * `border-border` (matching the shell top bar) and scroll independently. On
 * narrow viewports (`< lg`), panes stack vertically under `<main>`'s default
 * scroll container.
 */
export function InnerSidebarLayout({
  children,
  className,
  ...props
}: InnerSidebarLayoutProps) {
  return (
    <div
      data-slot="inner-sidebar-layout"
      className={cn(
        'flex min-h-0 w-full flex-1 flex-col lg:flex-row lg:overflow-hidden',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export interface InnerSidebarProps extends ComponentProps<'aside'> {
  /** Which edge of the layout this sidebar sits on (default: `'left'`). */
  readonly side?: InnerSidebarSide
}

export function InnerSidebar({
  side = 'left',
  className,
  children,
  ...props
}: InnerSidebarProps) {
  return (
    <aside
      data-slot="inner-sidebar-aside"
      data-side={side}
      className={cn(
        '-mx-6 shrink-0 border-border px-6 md:-mx-8 md:px-8 lg:mx-0 lg:w-64 lg:overflow-y-auto lg:overscroll-contain lg:p-4',
        side === 'left'
          ? 'border-b pb-6 lg:border-r lg:border-b-0'
          : 'border-t pt-6 lg:border-l lg:border-t-0',
        className,
      )}
      {...props}
    >
      {children}
    </aside>
  )
}

export type InnerSidebarNavProps = ComponentProps<'nav'>

/**
 * Navigation container for `InnerSidebar` holding one or more
 * `InnerSidebarNavGroup` sections (flat when a single group omits `label`, or
 * sectioned when groups provide `label`).
 */
export function InnerSidebarNav({
  className,
  children,
  ...props
}: InnerSidebarNavProps) {
  return (
    <nav
      data-slot="inner-sidebar-nav"
      className={cn('flex w-full min-w-0 flex-col gap-4', className)}
      {...props}
    >
      {children}
    </nav>
  )
}

export interface InnerSidebarNavGroupProps extends ComponentProps<'div'> {
  /** Optional section heading rendered with `SidebarGroupLabel`. */
  readonly label?: ReactNode
  /** Optional class overrides for the group label. */
  readonly labelClassName?: string
  /** Optional class overrides for the inner `<ul>` list element. */
  readonly listClassName?: string
}

/**
 * Navigation group inside `InnerSidebarNav` rendering an optional
 * `SidebarGroupLabel` heading and a semantic `<ul>` for `InnerSidebarNavItem`
 * children.
 */
export function InnerSidebarNavGroup({
  label,
  labelClassName,
  listClassName,
  className,
  children,
  ...props
}: InnerSidebarNavGroupProps) {
  const labelId = useId()
  const hasLabel =
    label !== undefined && label !== null && label !== false && label !== ''

  return (
    <div
      data-slot="inner-sidebar-nav-group"
      className={cn('flex w-full min-w-0 flex-col', className)}
      {...props}
    >
      {hasLabel ? (
        <SidebarGroupLabel id={labelId} className={labelClassName}>
          {label}
        </SidebarGroupLabel>
      ) : null}
      <ul
        data-slot="inner-sidebar-nav-list"
        aria-labelledby={hasLabel ? labelId : undefined}
        className={cn('flex w-full min-w-0 flex-col gap-1', listClassName)}
      >
        {children}
      </ul>
    </div>
  )
}

export type InnerSidebarNavItemProps = useRender.ComponentProps<'button'> &
  ComponentProps<'button'> &
  VariantProps<typeof sidebarMenuButtonVariants> & {
    /** Marks the item active (`data-active` and default `aria-current="page"`). */
    readonly isActive?: boolean
    /** Optional class overrides for the surrounding `<li>` element. */
    readonly itemClassName?: string
  }

/**
 * Interactive navigation link or button inside `InnerSidebarNav`. Reuses
 * `sidebarMenuButtonVariants` from `@ui/primitives/sidebar` without requiring
 * `SidebarProvider` or coupling to the outer sidebar's collapse state.
 */
export function InnerSidebarNavItem({
  render,
  isActive = false,
  variant = 'default',
  size = 'default',
  className,
  itemClassName,
  ...props
}: InnerSidebarNavItemProps) {
  const control = useRender({
    defaultTagName: 'button',
    props: mergeProps<'button'>(
      {
        ...(render === undefined ? { type: 'button' as const } : {}),
        ...(isActive ? { 'aria-current': 'page' as const } : {}),
        className: cn(sidebarMenuButtonVariants({ variant, size }), className),
      },
      props,
    ),
    render,
    state: {
      slot: 'inner-sidebar-nav-button',
      size,
      active: isActive,
    },
  })

  return (
    <li
      data-slot="inner-sidebar-nav-item"
      className={cn('relative', itemClassName)}
    >
      {control}
    </li>
  )
}

export interface InnerSidebarContentProps extends ComponentProps<'div'> {
  /** Max-width tier for the inner content container (default: `'default'`). */
  readonly width?: InnerSidebarContentWidth
  /** Optional class overrides for the width-constrained inner container. */
  readonly innerClassName?: string
  /**
   * When this value changes, the main content pane scrolls back to top before
   * paint while any sibling `InnerSidebar` preserves its scroll position.
   */
  readonly scrollResetKey?: string | number | null
}

export function InnerSidebarContent({
  width = 'default',
  innerClassName,
  scrollResetKey,
  className,
  children,
  ref,
  ...props
}: InnerSidebarContentProps) {
  const contentRef = useRef<HTMLDivElement>(null)
  const previousScrollResetKeyRef = useRef(scrollResetKey)

  const setContentRef = useCallback(
    (node: HTMLDivElement | null) => {
      contentRef.current = node
      assignRef(ref, node)
    },
    [ref],
  )

  useLayoutEffect(() => {
    if (previousScrollResetKeyRef.current === scrollResetKey) return
    previousScrollResetKeyRef.current = scrollResetKey
    const el = contentRef.current
    if (el) {
      el.scrollTop = 0
    }
  }, [scrollResetKey])

  return (
    <div
      ref={setContentRef}
      data-slot="inner-sidebar-content"
      data-scroll-restoration-id={INNER_SIDEBAR_CONTENT_SCROLL_RESTORATION_ID}
      className={cn(
        'min-w-0 flex-1 py-6 max-lg:first:pt-0 max-lg:last:pb-0 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:p-8',
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          'mx-auto w-full',
          contentWidthClasses[width],
          innerClassName,
        )}
      >
        {children}
      </div>
    </div>
  )
}

/** How much of the scroll area the pane's sticky header and docks cover, in pixels. */
export interface InnerSidebarPaneInsets {
  readonly top: number
  readonly bottom: number
}

const NO_INSETS: InnerSidebarPaneInsets = { top: 0, bottom: 0 }

/** CSS variables `InnerSidebarPane` sets on itself so scroll margins can clear its header and docks. */
const INSET_TOP_VAR = '--inner-sidebar-pane-inset-top'
const INSET_BOTTOM_VAR = '--inner-sidebar-pane-inset-bottom'

interface PaneRegistry {
  readonly register: (
    edge: 'top' | 'bottom',
    node: HTMLElement,
  ) => (() => void) | undefined
}

const PaneRegistryContext = createContext<PaneRegistry | null>(null)

function cssPixels(value: string): number {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

/** What a sticky element covers at its edge of the scrollport: its offset plus its height. */
function stickyCover(node: HTMLElement, edge: 'top' | 'bottom'): number {
  const style = node.ownerDocument.defaultView?.getComputedStyle(node)
  if (style?.position !== 'sticky') return 0
  return (
    cssPixels(edge === 'top' ? style.top : style.bottom) + node.offsetHeight
  )
}

function observeAttributes(
  node: HTMLElement,
  attributeFilter: string[],
  callback: () => void,
): (() => void) | undefined {
  if (typeof MutationObserver === 'undefined') return undefined
  const observer = new MutationObserver(callback)
  observer.observe(node, { attributes: true, attributeFilter })
  return () => observer.disconnect()
}

export interface InnerSidebarPaneProps extends ComponentProps<'div'> {
  /**
   * Called when the space the sticky header and docks cover changes. They cover
   * the scroll area only in the stacked layout (`< lg`), where the shell
   * scrolls; on `lg+` the pane's own scroll areas sit between them and both
   * insets are `0`.
   */
  readonly onInsetsChange?: (insets: InnerSidebarPaneInsets) => void
}

/**
 * Main pane of an `InnerSidebarLayout` with a non-scrolling header: an
 * `InnerSidebarPaneHeader` (holding an `InnerSidebarTopBar`), one or more
 * `InnerSidebarScrollArea` regions, and optional `InnerSidebarPaneDock` panels
 * under them.
 *
 * On `lg+` the pane fills the height and only its scroll areas scroll. On
 * narrow viewports it stacks under the sidebar, the shell scrolls, and the
 * header and docks stick to the top and bottom. The pane sets
 * `--inner-sidebar-pane-inset-top` and `--inner-sidebar-pane-inset-bottom` on
 * itself so content can keep `scroll-margin` clear of them.
 */
export function InnerSidebarPane({
  onInsetsChange,
  className,
  children,
  ref,
  ...props
}: InnerSidebarPaneProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const onInsetsChangeRef = useRef(onInsetsChange)
  useLayoutEffect(() => {
    onInsetsChangeRef.current = onInsetsChange
  }, [onInsetsChange])

  const [registry] = useState(() => {
    const nodes = {
      top: new Set<HTMLElement>(),
      bottom: new Set<HTMLElement>(),
    }
    let last = NO_INSETS
    const measure = () => {
      const root = rootRef.current
      if (!root) return
      let top = 0
      let bottom = 0
      for (const node of nodes.top) {
        top = Math.max(top, stickyCover(node, 'top'))
      }
      for (const node of nodes.bottom) {
        bottom = Math.max(bottom, stickyCover(node, 'bottom'))
      }
      root.style.setProperty(INSET_TOP_VAR, `${top}px`)
      root.style.setProperty(INSET_BOTTOM_VAR, `${bottom}px`)
      if (top === last.top && bottom === last.bottom) return
      last = { top, bottom }
      onInsetsChangeRef.current?.(last)
    }
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    return {
      measure,
      observer,
      register: (edge: 'top' | 'bottom', node: HTMLElement) => {
        nodes[edge].add(node)
        observer?.observe(node)
        const stopObservingAttributes = observeAttributes(
          node,
          ['class', 'style'],
          measure,
        )
        measure()
        return () => {
          stopObservingAttributes?.()
          nodes[edge].delete(node)
          observer?.unobserve(node)
          measure()
        }
      },
    }
  })

  const setRootRef = useCallback(
    (node: HTMLDivElement | null) => {
      rootRef.current = node
      assignRef(ref, node)
      if (!node) return
      // Crossing `lg` resizes the pane and turns the header sticky or back.
      registry.observer?.observe(node)
      // Toggling AppShell floating chrome changes sticky header `top` without
      // resizing the pane or header box.
      const clearanceHost = node.closest<HTMLElement>(
        '[data-slot="app-shell-main-inner"]',
      )
      const stopObservingClearance = clearanceHost
        ? observeAttributes(
            clearanceHost,
            ['data-floating-clearance'],
            registry.measure,
          )
        : undefined
      registry.measure()
      // React 19 calls this cleanup instead of calling the ref again with null.
      return () => {
        stopObservingClearance?.()
        registry.observer?.unobserve(node)
        rootRef.current = null
        assignRef(ref, null)
      }
    },
    [ref, registry],
  )

  return (
    <PaneRegistryContext.Provider value={registry}>
      <div
        ref={setRootRef}
        data-slot="inner-sidebar-pane"
        className={cn(
          'flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-hidden',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </PaneRegistryContext.Provider>
  )
}

function useRegisteredRef<T extends HTMLElement>(
  edge: 'top' | 'bottom',
  ref: Ref<T> | undefined,
) {
  const registry = useContext(PaneRegistryContext)
  return useCallback(
    (node: T | null) => {
      assignRef(ref, node)
      if (!node) return
      const unregister = registry?.register(edge, node)
      // React 19 calls this cleanup instead of calling the ref again with null.
      return () => {
        unregister?.()
        assignRef(ref, null)
      }
    },
    [edge, ref, registry],
  )
}

/** Hands `node` to a forwarded ref, either callback or object. */
function assignRef<T>(ref: Ref<T> | undefined, node: T | null): void {
  if (typeof ref === 'function') {
    ref(node)
  } else if (ref) {
    ref.current = node
  }
}

/**
 * The part of an `InnerSidebarPane` above its scroll areas: the top bar and
 * anything that must stay visible with it, such as notices. Edge-to-edge;
 * sticks to the top in the stacked layout (`< lg`).
 */
export function InnerSidebarPaneHeader({
  className,
  children,
  ref,
  ...props
}: ComponentProps<'div'>) {
  const setRef = useRegisteredRef('top', ref)
  return (
    <div
      ref={setRef}
      data-slot="inner-sidebar-pane-header"
      className={cn(
        'z-10 shrink-0 bg-background max-lg:sticky max-lg:top-0 max-lg:-mx-6 md:max-lg:-mx-8',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

/**
 * Full-width bar across the top of an `InnerSidebarPane` with a bottom border:
 * tools on the left, actions on the right. Place inside `InnerSidebarPaneHeader`.
 */
export function InnerSidebarTopBar({
  className,
  children,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="inner-sidebar-top-bar"
      className={cn(
        'flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-2 max-lg:px-6 md:max-lg:px-8',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

/**
 * Scrollable region inside an `InnerSidebarPane` on `lg+`. A pane may hold
 * several side by side; each keeps its own scroll position. In the stacked
 * layout (`< lg`) the shell scrolls instead.
 */
export function InnerSidebarScrollArea({
  className,
  children,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="inner-sidebar-scroll-area"
      className={cn(
        'min-h-0 min-w-0 flex-1 lg:overflow-y-auto lg:overscroll-contain',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

/**
 * Panel docked under a scroll area of an `InnerSidebarPane`, such as a review
 * list or status bar. Never scrolls away: on `lg+` it sits under the scroll
 * area, and in the stacked layout (`< lg`) it sticks to the bottom.
 */
export function InnerSidebarPaneDock({
  className,
  children,
  ref,
  ...props
}: ComponentProps<'div'>) {
  const setRef = useRegisteredRef('bottom', ref)
  return (
    <div
      ref={setRef}
      data-slot="inner-sidebar-pane-dock"
      className={cn(
        'z-10 shrink-0 bg-background max-lg:sticky max-lg:bottom-0',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
