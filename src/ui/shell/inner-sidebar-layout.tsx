import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cn } from '@ui/lib/utils'
import { Button } from '@ui/primitives/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@ui/primitives/collapsible'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@ui/primitives/drawer'
import {
  SidebarGroupLabel,
  sidebarMenuButtonVariants,
} from '@ui/primitives/sidebar'
import type { VariantProps } from 'class-variance-authority'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ListIcon,
  XIcon,
} from 'lucide-react'
import {
  type ComponentProps,
  createContext,
  isValidElement,
  type ReactNode,
  type Ref,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

export type InnerSidebarSide = 'left' | 'right'
export type InnerSidebarContentWidth = 'narrow' | 'default' | 'wide' | 'full'
export type InnerSidebarMobileBehavior = 'drawer' | 'collapsible' | 'stacked'

export const INNER_SIDEBAR_CONTENT_SCROLL_RESTORATION_ID =
  'inner-sidebar-content'

const LG_BREAKPOINT_PX = 1024
const BELOW_LG_QUERY = '(width < 64rem)'
const AT_LEAST_LG_QUERY = '(min-width: 64rem)'

const contentWidthClasses: Record<InnerSidebarContentWidth, string> = {
  narrow: 'max-w-2xl',
  default: 'max-w-5xl',
  wide: 'max-w-7xl',
  full: 'w-full',
}

const InnerSidebarLayoutMobileBehaviorContext =
  createContext<InnerSidebarMobileBehavior>('drawer')

interface InnerSidebarMobileContextValue {
  readonly close: () => void
}

const InnerSidebarMobileContext =
  createContext<InnerSidebarMobileContextValue | null>(null)

function isViewportBelowLg(): boolean {
  if (typeof window === 'undefined') return false
  if (typeof window.matchMedia === 'function') {
    const belowMql = window.matchMedia(BELOW_LG_QUERY)
    if (belowMql.matches) return true
    const desktopMql = window.matchMedia(AT_LEAST_LG_QUERY)
    if (desktopMql.matches) return false
  }
  return window.innerWidth < LG_BREAKPOINT_PX
}

function useIsBelowLg(enabled: boolean): boolean {
  const [isBelowLg, setIsBelowLg] = useState(() =>
    enabled ? isViewportBelowLg() : false,
  )

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    const update = () => {
      setIsBelowLg(isViewportBelowLg())
    }
    update()
    const belowMql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia(BELOW_LG_QUERY)
        : null
    const desktopMql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia(AT_LEAST_LG_QUERY)
        : null
    belowMql?.addEventListener('change', update)
    desktopMql?.addEventListener('change', update)
    window.addEventListener('resize', update)
    return () => {
      belowMql?.removeEventListener('change', update)
      desktopMql?.removeEventListener('change', update)
      window.removeEventListener('resize', update)
    }
  }, [enabled])

  return enabled ? isBelowLg : false
}

function collectReadableText(node: ReactNode, parts: string[]): void {
  if (node === null || node === undefined || typeof node === 'boolean') return
  if (typeof node === 'string') {
    const trimmed = node.trim()
    if (trimmed) parts.push(trimmed)
    return
  }
  if (typeof node === 'number') {
    parts.push(String(node))
    return
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      collectReadableText(child, parts)
    }
    return
  }
  if (isValidElement(node)) {
    const elementProps = node.props as {
      'aria-hidden'?: boolean | 'true' | 'false'
      children?: ReactNode
    }
    if (
      elementProps['aria-hidden'] === true ||
      elementProps['aria-hidden'] === 'true'
    ) {
      return
    }
    collectReadableText(elementProps.children, parts)
  }
}

function extractReadableText(node: ReactNode): string | undefined {
  const parts: string[] = []
  collectReadableText(node, parts)
  const text = parts.join(' ').trim()
  return text || undefined
}

function findActiveNavItemLabel(node: ReactNode): string | undefined {
  if (
    node === null ||
    node === undefined ||
    typeof node === 'boolean' ||
    typeof node === 'string' ||
    typeof node === 'number'
  ) {
    return undefined
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = findActiveNavItemLabel(child)
      if (match !== undefined) return match
    }
    return undefined
  }
  if (isValidElement(node)) {
    if (node.type === InnerSidebarNavItem) {
      const itemProps = node.props as InnerSidebarNavItemProps
      if (!itemProps.isActive) return undefined
      const renderChildren = isValidElement(itemProps.render)
        ? (itemProps.render.props as { children?: ReactNode }).children
        : undefined
      return (
        extractReadableText(itemProps.children) ??
        extractReadableText(renderChildren) ??
        (typeof itemProps['aria-label'] === 'string'
          ? itemProps['aria-label'].trim() || undefined
          : undefined)
      )
    }
    const elementProps = node.props as { children?: ReactNode }
    return findActiveNavItemLabel(elementProps.children)
  }
  return undefined
}

export interface InnerSidebarLayoutProps extends ComponentProps<'div'> {
  readonly children: ReactNode
  /**
   * Default mobile (`< lg`) behavior for child `InnerSidebar` panes
   * (default: `'drawer'`). Individual `InnerSidebar` instances can override
   * this with their own `mobileBehavior` prop.
   */
  readonly mobileBehavior?: InnerSidebarMobileBehavior
}

/**
 * Full-bleed split layout supporting an optional left `InnerSidebar`, an
 * `InnerSidebarContent` or `InnerSidebarPane` main region, and an optional
 * right `InnerSidebar`.
 *
 * Coordinates natively with `AppShell` via `src/theme/adapters/shadcn.css`: on
 * desktop (`lg+`), sidebars are separated from the main pane by a 1px
 * `border-border` (matching the shell top bar) and scroll independently. On
 * narrow viewports (`< lg`), `InnerSidebar` collapses into a compact bar that
 * opens a mobile `Drawer` (or `Collapsible` panel) by default, or stacks
 * inline when `mobileBehavior="stacked"` is set.
 */
export function InnerSidebarLayout({
  children,
  className,
  mobileBehavior = 'drawer',
  ...props
}: InnerSidebarLayoutProps) {
  return (
    <InnerSidebarLayoutMobileBehaviorContext.Provider value={mobileBehavior}>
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
    </InnerSidebarLayoutMobileBehaviorContext.Provider>
  )
}

export interface InnerSidebarProps extends ComponentProps<'aside'> {
  /** Which edge of the layout this sidebar sits on (default: `'left'`). */
  readonly side?: InnerSidebarSide
  /**
   * Presentation below the `lg` breakpoint (`< 64rem`):
   * - `'drawer'` (default): compact trigger bar opening a mobile `Drawer` on `side`.
   * - `'collapsible'`: compact trigger bar expanding an inline `Collapsible` panel.
   * - `'stacked'`: always-expanded stacked `<aside>` in normal document flow.
   */
  readonly mobileBehavior?: InnerSidebarMobileBehavior
  /**
   * Heading displayed in the mobile drawer header and used as a fallback label
   * when no `mobileTriggerLabel` or active `InnerSidebarNavItem` is present.
   * Falls back to `aria-label`, then `'Navigation'`.
   */
  readonly mobileTitle?: ReactNode
  /**
   * Explicit label for the compact mobile trigger button on `< lg`. When
   * omitted, automatically reads the active `InnerSidebarNavItem` label if
   * present, falling back to `mobileTitle`, `aria-label`, or `'Navigation'`.
   */
  readonly mobileTriggerLabel?: ReactNode
  /** Controlled open state for the mobile drawer or collapsible panel. */
  readonly mobileOpen?: boolean
  /** Callback fired when the mobile drawer or collapsible panel opens or closes. */
  readonly onMobileOpenChange?: (open: boolean) => void
}

export function InnerSidebar({
  side = 'left',
  mobileBehavior,
  mobileTitle,
  mobileTriggerLabel,
  mobileOpen,
  onMobileOpenChange,
  'aria-label': ariaLabel,
  className,
  children,
  ...props
}: InnerSidebarProps) {
  const layoutMobileBehavior = useContext(
    InnerSidebarLayoutMobileBehaviorContext,
  )
  const resolvedMobileBehavior = mobileBehavior ?? layoutMobileBehavior
  const isBelowLg = useIsBelowLg(resolvedMobileBehavior !== 'stacked')
  const useMobilePresentation =
    resolvedMobileBehavior !== 'stacked' && isBelowLg

  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const isControlled = mobileOpen !== undefined
  const open = isControlled ? mobileOpen : uncontrolledOpen

  const setOpen = useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(nextOpen)
      }
      onMobileOpenChange?.(nextOpen)
    },
    [isControlled, onMobileOpenChange],
  )

  useEffect(() => {
    if (!useMobilePresentation && !isControlled) {
      setUncontrolledOpen(false)
    }
  }, [isControlled, useMobilePresentation])

  const closeMobile = useCallback(() => {
    setOpen(false)
  }, [setOpen])

  const mobileContextValue = useMemo<InnerSidebarMobileContextValue>(
    () => ({ close: closeMobile }),
    [closeMobile],
  )

  if (!useMobilePresentation) {
    return (
      <aside
        data-slot="inner-sidebar-aside"
        data-side={side}
        aria-label={ariaLabel}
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

  const resolvedTitle = mobileTitle ?? ariaLabel ?? 'Navigation'
  const detectedActiveLabel =
    mobileTriggerLabel === undefined
      ? findActiveNavItemLabel(children)
      : undefined
  const resolvedTriggerLabel =
    mobileTriggerLabel ?? detectedActiveLabel ?? resolvedTitle
  const landmarkLabel =
    ariaLabel ?? (typeof mobileTitle === 'string' ? mobileTitle : undefined)
  // Layer above `InnerSidebarPaneHeader` (`z-10`, whose upward `box-shadow`
  // masks `-3.5rem` under floating chrome) while staying below `AppShell`
  // floating controls (`z-20`).
  const mobileBarClassName = cn(
    'relative z-11 -mx-6 shrink-0 border-border px-6 md:-mx-8 md:px-8',
    side === 'left' ? 'border-b pb-3' : 'border-t pt-3',
    className,
  )

  if (resolvedMobileBehavior === 'collapsible') {
    return (
      <aside
        data-slot="inner-sidebar-mobile-bar"
        data-side={side}
        data-mobile-behavior="collapsible"
        aria-label={landmarkLabel}
        className={mobileBarClassName}
        {...props}
      >
        <Collapsible
          open={open}
          onOpenChange={setOpen}
          className="flex flex-col"
        >
          <CollapsibleTrigger
            data-slot="inner-sidebar-mobile-trigger"
            render={
              <Button
                type="button"
                variant="outline"
                className="h-9 w-full justify-between gap-2 px-3 font-medium"
              />
            }
          >
            <span className="flex min-w-0 items-center gap-2">
              <ListIcon
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="truncate">{resolvedTriggerLabel}</span>
            </span>
            <ChevronDownIcon
              className={cn(
                'size-4 shrink-0 text-muted-foreground transition-transform duration-200',
                open && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsibleContent
            data-slot="inner-sidebar-mobile-panel"
            className="pt-3"
          >
            <InnerSidebarMobileContext.Provider value={mobileContextValue}>
              {children}
            </InnerSidebarMobileContext.Provider>
          </CollapsibleContent>
        </Collapsible>
      </aside>
    )
  }

  return (
    <aside
      data-slot="inner-sidebar-mobile-bar"
      data-side={side}
      data-mobile-behavior="drawer"
      aria-label={landmarkLabel}
      className={mobileBarClassName}
      {...props}
    >
      <Drawer open={open} onOpenChange={setOpen} swipeDirection={side}>
        <DrawerTrigger
          data-slot="inner-sidebar-mobile-trigger"
          render={
            <Button
              type="button"
              variant="outline"
              className="h-9 w-full justify-between gap-2 px-3 font-medium"
            />
          }
        >
          <span className="flex min-w-0 items-center gap-2">
            <ListIcon
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="truncate">{resolvedTriggerLabel}</span>
          </span>
          <ChevronRightIcon
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </DrawerTrigger>
        <DrawerContent
          data-inner-sidebar-drawer=""
          data-side={side}
          className="rounded-none border-0 shadow-lg [--drawer-inset:0px] data-[swipe-direction=left]:border-r data-[swipe-direction=right]:border-l"
        >
          <DrawerHeader className="border-b pe-12 pb-4 text-left">
            <DrawerTitle>{resolvedTitle}</DrawerTitle>
          </DrawerHeader>
          <DrawerClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 end-3 z-10"
              />
            }
          >
            <XIcon aria-hidden="true" />
            <span className="sr-only">Close</span>
          </DrawerClose>
          <div className="min-h-0 min-w-0 flex-auto overflow-y-auto overscroll-contain p-4">
            <InnerSidebarMobileContext.Provider value={mobileContextValue}>
              {children}
            </InnerSidebarMobileContext.Provider>
          </div>
        </DrawerContent>
      </Drawer>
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
  const mobileContext = useContext(InnerSidebarMobileContext)
  const control = useRender({
    defaultTagName: 'button',
    props: mergeProps<'button'>(
      {
        ...(render === undefined ? { type: 'button' as const } : {}),
        ...(isActive ? { 'aria-current': 'page' as const } : {}),
        ...(mobileContext
          ? {
              onClick: (event) => {
                const target = event.currentTarget
                if (
                  target.hasAttribute('disabled') ||
                  target.getAttribute('aria-disabled') === 'true'
                ) {
                  return
                }
                mobileContext.close()
              },
            }
          : {}),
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
