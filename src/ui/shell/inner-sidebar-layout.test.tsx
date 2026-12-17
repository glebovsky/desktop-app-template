import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineAppConfig } from '@app/config/template-defaults'
import { defineModule } from '@app/modules/define-module'
import { AppProviders } from '@app/providers'
import { createActivityService } from '@app/services/activity-service'
import type { AppServices } from '@app/services/app-services'
import { createClipboardService } from '@app/services/clipboard-service'
import { createNoopCloseGuardService } from '@app/services/close-guard-service'
import { createCommandService } from '@app/services/command-service'
import { createNoopConnectivityService } from '@app/services/connectivity-service'
import { createHotkeyService } from '@app/services/hotkey-service'
import { createNoopLogService } from '@app/services/log-service'
import {
  createMemoryPreferencesStorage,
  createPreferencesService,
} from '@app/services/preferences-service'
import { createThemeService } from '@app/services/theme-service'
import { createNoopUpdateService } from '@app/services/update-service'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useRouterState,
} from '@tanstack/react-router'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FileTextIcon } from 'lucide-react'
import { createRef, useEffect, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { appConfig } from '@/app.config'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import { router as appRouter } from '@/router'
import { AppShell } from './app-shell'
import {
  INNER_SIDEBAR_CONTENT_SCROLL_RESTORATION_ID,
  InnerSidebar,
  InnerSidebarContent,
  InnerSidebarLayout,
  InnerSidebarNav,
  InnerSidebarNavGroup,
  InnerSidebarNavItem,
  InnerSidebarPane,
  InnerSidebarPaneDock,
  InnerSidebarPaneHeader,
  InnerSidebarScrollArea,
  InnerSidebarTopBar,
} from './inner-sidebar-layout'
import { NavigationLink } from './navigation-link'

const shadcnAdapterCss = readFileSync(
  resolve(process.cwd(), 'src/theme/adapters/shadcn.css'),
  'utf8',
)

function createTestServices(options?: {
  readonly online?: boolean
  readonly connectivity?: AppServices['connectivity']
}): AppServices {
  const storage = createMemoryPreferencesStorage()
  const isOnline = options?.online ?? true
  return {
    files: {
      capabilities: {
        open: 'unsupported',
        saveAs: 'unsupported',
        download: false,
      },
      openFile: async () => ({ status: 'cancelled' }),
      saveFile: async () => ({ status: 'cancelled' }),
      release: () => {},
    },
    clipboard: createClipboardService(
      {
        writeText: async () => ({ status: 'completed' }),
        clear: async () => ({ status: 'completed' }),
      },
      { write: 'available', clear: 'reliable' },
    ),
    activity: createActivityService({ subscribe: () => () => {} }),
    connectivity:
      options?.connectivity ??
      (isOnline
        ? createNoopConnectivityService()
        : {
            isOnline: () => false,
            subscribe: () => () => {},
          }),
    hotkeys: createHotkeyService(createNativeBrowserHotkeySource()),
    theme: createThemeService(
      {
        readPreferences: () => null,
        writePreferences: () => true,
        getSystemTheme: () => 'light',
        subscribeToSystemTheme: () => () => {},
        applyTheme: () => {},
      },
      {
        defaultPalette: appConfig.defaultPalette,
        validPalettes: appConfig.palettes.map((palette) => palette.id),
      },
    ),
    preferences: createPreferencesService(storage, 'inner-sidebar-layout.test'),
    commands: createCommandService(),
    platform: {
      kind: 'browser',
      isMacOS: true,
      prefersReducedMotion: () => true,
      subscribeReducedMotion: () => () => {},
      subscribeOpenSettings: () => () => {},
      subscribeCheckForUpdates: () => () => {},
      isFullscreen: async () => false,
      subscribeFullscreenChange: () => () => {},
      revealWindow: async () => {},
      getBuildManifest: async () => ({
        buildId: 'test-build',
        version: '1.0.0',
        builtAt: '2026-01-01T00:00:00.000Z',
      }),
      openExternal: async () => true,
    },
    updates: createNoopUpdateService(),
    log: createNoopLogService(),
    closeGuard: createNoopCloseGuardService(),
  }
}

function ScrollObserver({
  activeKey,
  onObserve,
}: {
  readonly activeKey: string
  readonly onObserve: (key: string) => void
}) {
  useEffect(() => {
    onObserve(activeKey)
  }, [activeKey, onObserve])
  return <div>{activeKey}</div>
}

const originalInnerWidth = window.innerWidth
const originalMatchMedia = window.matchMedia

function setViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })
}

function createControllableMatchMedia(initialBelowLg: boolean) {
  let belowLg = initialBelowLg
  const listeners = new Map<string, Set<EventListener>>()

  const getMatches = (query: string) => {
    if (query === '(width < 64rem)') return belowLg
    if (query === '(min-width: 64rem)') return !belowLg
    return false
  }

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => {
      if (!listeners.has(query)) {
        listeners.set(query, new Set())
      }
      const queryListeners = listeners.get(query)
      return {
        get matches() {
          return getMatches(query)
        },
        media: query,
        onchange: null,
        addEventListener: (_type: string, listener: EventListener) => {
          queryListeners?.add(listener)
        },
        removeEventListener: (_type: string, listener: EventListener) => {
          queryListeners?.delete(listener)
        },
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      } as MediaQueryList
    },
  })

  return {
    setBelowLg(next: boolean) {
      belowLg = next
      for (const [query, queryListeners] of listeners) {
        const event = {
          matches: getMatches(query),
          media: query,
        } as MediaQueryListEvent
        for (const listener of queryListeners) {
          listener(event)
        }
      }
    },
  }
}

afterEach(() => {
  setViewportWidth(originalInnerWidth)
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  })
  vi.unstubAllGlobals()
})

describe('InnerSidebarLayout', () => {
  test('renders left, right, or both inner sidebars with matching borders, independent scroll panes, and content width tiers', () => {
    const { rerender } = render(
      <InnerSidebarLayout data-testid="split-layout">
        <InnerSidebar side="left" aria-label="Left sidebar">
          <nav>Left links</nav>
        </InnerSidebar>
        <InnerSidebarContent width="default">
          <div>Article body</div>
        </InnerSidebarContent>
        <InnerSidebar
          side="right"
          aria-label="Right sidebar"
          className="lg:w-80"
        >
          <div>Inspector</div>
        </InnerSidebar>
      </InnerSidebarLayout>,
    )

    const root = screen.getByTestId('split-layout')
    expect(root).toHaveAttribute('data-slot', 'inner-sidebar-layout')
    expect(root).toHaveClass(
      'flex',
      'min-h-0',
      'w-full',
      'flex-1',
      'flex-col',
      'lg:flex-row',
      'lg:overflow-hidden',
    )

    const leftAside = screen.getByRole('complementary', {
      name: 'Left sidebar',
    })
    expect(leftAside).toHaveAttribute('data-slot', 'inner-sidebar-aside')
    expect(leftAside).toHaveAttribute('data-side', 'left')
    expect(leftAside).toHaveClass(
      'shrink-0',
      'border-b',
      'border-border',
      'lg:w-64',
      'lg:overflow-y-auto',
      'lg:overscroll-contain',
      'lg:border-r',
      'lg:border-b-0',
    )
    expect(within(leftAside).getByText('Left links')).toBeVisible()

    const rightAside = screen.getByRole('complementary', {
      name: 'Right sidebar',
    })
    expect(rightAside).toHaveAttribute('data-slot', 'inner-sidebar-aside')
    expect(rightAside).toHaveAttribute('data-side', 'right')
    expect(rightAside).toHaveClass(
      'shrink-0',
      'border-t',
      'border-border',
      'lg:w-80',
      'lg:overflow-y-auto',
      'lg:overscroll-contain',
      'lg:border-l',
      'lg:border-t-0',
    )
    expect(rightAside).not.toHaveClass('lg:w-64')
    expect(within(rightAside).getByText('Inspector')).toBeVisible()

    const content = root.querySelector('[data-slot="inner-sidebar-content"]')
    expect(content).not.toBeNull()
    expect(content).toHaveAttribute(
      'data-scroll-restoration-id',
      INNER_SIDEBAR_CONTENT_SCROLL_RESTORATION_ID,
    )
    expect(content).toHaveClass(
      'min-w-0',
      'flex-1',
      'max-lg:first:pt-0',
      'max-lg:last:pb-0',
      'lg:min-h-0',
      'lg:overflow-y-auto',
      'lg:overscroll-contain',
      'lg:p-8',
    )
    expect(content).not.toHaveClass('first:pt-0', 'last:pb-0')
    expect(content?.firstElementChild).toHaveClass(
      'mx-auto',
      'w-full',
      'max-w-5xl',
    )

    rerender(
      <InnerSidebarLayout data-testid="split-layout">
        <InnerSidebarContent width="narrow">
          <div>Narrow</div>
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )
    expect(
      screen
        .getByTestId('split-layout')
        .querySelector('[data-slot="inner-sidebar-content"]')
        ?.firstElementChild,
    ).toHaveClass('max-w-2xl')

    rerender(
      <InnerSidebarLayout data-testid="split-layout">
        <InnerSidebarContent width="wide">
          <div>Wide</div>
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )
    expect(
      screen
        .getByTestId('split-layout')
        .querySelector('[data-slot="inner-sidebar-content"]')
        ?.firstElementChild,
    ).toHaveClass('max-w-7xl')

    rerender(
      <InnerSidebarLayout data-testid="split-layout">
        <InnerSidebarContent width="full">
          <div>Full</div>
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )
    const fullInner = screen
      .getByTestId('split-layout')
      .querySelector('[data-slot="inner-sidebar-content"]')?.firstElementChild
    expect(fullInner).toHaveClass('mx-auto', 'w-full')
    expect(fullInner).not.toHaveClass('max-w-2xl', 'max-w-5xl', 'max-w-7xl')
  })

  test('merges custom slot classNames and forwards attributes', () => {
    render(
      <InnerSidebarLayout className="custom-root" data-testid="custom-layout">
        <InnerSidebar side="right" className="lg:w-72" aria-label="Properties">
          <div>Properties</div>
        </InnerSidebar>
        <InnerSidebarContent className="lg:p-6" innerClassName="grid gap-4">
          <div>Body</div>
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )

    const root = screen.getByTestId('custom-layout')
    const aside = root.querySelector('[data-slot="inner-sidebar-aside"]')
    const content = root.querySelector('[data-slot="inner-sidebar-content"]')

    expect(root).toHaveClass('custom-root')
    expect(aside).toHaveClass('lg:w-72')
    expect(aside).not.toHaveClass('lg:w-64')
    expect(content).toHaveClass('lg:p-6')
    expect(content).not.toHaveClass('lg:p-8')
    expect(content?.firstElementChild).toHaveClass('grid', 'gap-4')
  })

  test('resets only the content pane scrollTop during layout phase when scrollResetKey changes', () => {
    const observedScrollTops: number[] = []
    let contentEl: HTMLElement | null = null
    const observe = () => {
      if (contentEl) {
        observedScrollTops.push(contentEl.scrollTop)
      }
    }

    const { rerender } = render(
      <InnerSidebarLayout data-testid="scroll-layout">
        <InnerSidebar side="left" aria-label="Navigation">
          <div>Nav</div>
        </InnerSidebar>
        <InnerSidebarContent scrollResetKey="overview">
          <ScrollObserver activeKey="overview" onObserve={observe} />
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )

    const root = screen.getByTestId('scroll-layout')
    const aside = root.querySelector<HTMLElement>(
      '[data-slot="inner-sidebar-aside"]',
    )
    contentEl = root.querySelector<HTMLElement>(
      '[data-slot="inner-sidebar-content"]',
    )
    expect(aside).not.toBeNull()
    expect(contentEl).not.toBeNull()
    if (!aside || !contentEl) return

    aside.scrollTop = 180
    contentEl.scrollTop = 420
    observedScrollTops.length = 0

    // Same key leaves both scroll positions intact.
    rerender(
      <InnerSidebarLayout data-testid="scroll-layout">
        <InnerSidebar side="left" aria-label="Navigation">
          <div>Nav</div>
        </InnerSidebar>
        <InnerSidebarContent scrollResetKey="overview">
          <ScrollObserver activeKey="overview" onObserve={observe} />
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )
    expect(aside.scrollTop).toBe(180)
    expect(contentEl.scrollTop).toBe(420)

    // Changing scrollResetKey resets content scrollTop before child passive
    // effects while preserving sidebar scroll.
    rerender(
      <InnerSidebarLayout data-testid="scroll-layout">
        <InnerSidebar side="left" aria-label="Navigation">
          <div>Nav</div>
        </InnerSidebar>
        <InnerSidebarContent scrollResetKey="cards">
          <ScrollObserver activeKey="cards" onObserve={observe} />
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )
    expect(observedScrollTops).toEqual([0])
    expect(contentEl.scrollTop).toBe(0)
    expect(aside.scrollTop).toBe(180)
  })

  test('forwards ref on InnerSidebarContent while preserving scrollResetKey behavior', () => {
    const contentRef = createRef<HTMLDivElement>()
    let callbackNode: HTMLDivElement | null = null

    const { rerender, unmount } = render(
      <InnerSidebarLayout data-testid="ref-layout">
        <InnerSidebarContent ref={contentRef} scrollResetKey="first">
          <div>First</div>
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )

    const contentEl = screen
      .getByTestId('ref-layout')
      .querySelector<HTMLDivElement>('[data-slot="inner-sidebar-content"]')
    expect(contentRef.current).toBe(contentEl)

    if (contentEl) {
      contentEl.scrollTop = 260
    }

    rerender(
      <InnerSidebarLayout data-testid="ref-layout">
        <InnerSidebarContent
          ref={(node) => {
            callbackNode = node
          }}
          scrollResetKey="second"
        >
          <div>Second</div>
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )

    expect(callbackNode).toBe(contentEl)
    expect(contentEl?.scrollTop).toBe(0)

    unmount()
    expect(callbackNode).toBeNull()
  })

  test('defines desktop full-bleed shell hooks and floating top clearance in src/theme/adapters/shadcn.css', () => {
    expect(shadcnAdapterCss).toContain('@media (min-width: 64rem)')
    expect(shadcnAdapterCss).toContain(
      '[data-slot="app-shell-main"]:has([data-slot="inner-sidebar-layout"])',
    )
    expect(shadcnAdapterCss).toMatch(
      /\[data-slot="app-shell-main"\]:has\(\[data-slot="inner-sidebar-layout"\]\)\s*\{\s*overflow:\s*hidden;/,
    )
    expect(shadcnAdapterCss).toMatch(
      /\[data-slot="app-shell-main"\]:has\(\[data-slot="inner-sidebar-layout"\]\)\s*>\s*\[data-slot="app-shell-main-inner"\]\s*\{[\s\S]*?min-height:\s*0;[\s\S]*?padding:\s*0;/,
    )
    expect(shadcnAdapterCss).toMatch(
      /\[data-slot="app-shell-main-inner"\]\[data-floating-clearance\]\s+\[data-slot="inner-sidebar-aside"\],[\s\S]*?\[data-slot="inner-sidebar-content"\],[\s\S]*?\[data-slot="inner-sidebar-pane"\]\s*\{[\s\S]*?padding-top:\s*3\.5rem;/,
    )
    // Stacked, the pane header sticks under floating controls and masks scrolling content above it.
    expect(shadcnAdapterCss).toMatch(
      /@media \(width < 64rem\)\s*\{\s*\[data-slot="app-shell-main-inner"\]\[data-floating-clearance\]\s+\[data-slot="inner-sidebar-pane-header"\]\s*\{\s*top:\s*3\.5rem;\s*box-shadow:\s*0 -3\.5rem 0 var\(--background\);/,
    )
  })
})

describe('InnerSidebarNav', () => {
  test('renders flat standalone buttons and links without SidebarProvider', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const buttonRef = createRef<HTMLButtonElement>()

    render(
      <InnerSidebarNav aria-label="Documentation" className="custom-nav">
        <InnerSidebarNavGroup className="custom-group" listClassName="gap-2">
          <InnerSidebarNavItem
            ref={buttonRef}
            isActive
            onClick={onSelect}
            itemClassName="custom-li"
          >
            <FileTextIcon aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">Getting started</span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">
              v3
            </span>
          </InnerSidebarNavItem>
          <InnerSidebarNavItem
            variant="outline"
            size="sm"
            type="submit"
            className="custom-btn"
          >
            <span>Submit action</span>
          </InnerSidebarNavItem>
          <InnerSidebarNavItem disabled>
            <span>Disabled item</span>
          </InnerSidebarNavItem>
          <InnerSidebarNavItem
            isActive
            aria-current="step"
            render={<a href="/manual.pdf" download />}
          >
            <span>Download manual</span>
          </InnerSidebarNavItem>
          <InnerSidebarNavItem isActive aria-current="false">
            <span>Active without page state</span>
          </InnerSidebarNavItem>
        </InnerSidebarNavGroup>
      </InnerSidebarNav>,
    )

    const nav = screen.getByRole('navigation', { name: 'Documentation' })
    expect(nav).toHaveAttribute('data-slot', 'inner-sidebar-nav')
    expect(nav).toHaveClass(
      'flex',
      'w-full',
      'min-w-0',
      'flex-col',
      'gap-4',
      'custom-nav',
    )

    const group = nav.querySelector('[data-slot="inner-sidebar-nav-group"]')
    expect(group).not.toBeNull()
    expect(group).toHaveClass(
      'flex',
      'w-full',
      'min-w-0',
      'flex-col',
      'custom-group',
    )
    expect(nav.querySelector('[data-slot="sidebar-group-label"]')).toBeNull()

    const list = within(nav).getByRole('list')
    expect(list).toHaveAttribute('data-slot', 'inner-sidebar-nav-list')
    expect(list).not.toHaveAttribute('aria-labelledby')
    expect(list).toHaveClass('flex', 'w-full', 'min-w-0', 'flex-col', 'gap-2')

    const activeBtn = screen.getByRole('button', {
      name: /Getting started/,
    })
    expect(buttonRef.current).toBe(activeBtn)
    expect(activeBtn).toHaveAttribute('type', 'button')
    expect(activeBtn).toHaveAttribute('data-slot', 'inner-sidebar-nav-button')
    expect(activeBtn).toHaveAttribute('data-active')
    expect(activeBtn).toHaveAttribute('aria-current', 'page')
    expect(activeBtn).toHaveClass(
      'flex',
      'w-full',
      'items-center',
      'gap-2',
      'rounded-md',
      'h-8',
      'text-sm',
      'data-active:bg-sidebar-accent',
      'data-active:font-medium',
      'data-active:text-sidebar-accent-foreground',
    )
    expect(activeBtn.closest('li')).toHaveAttribute(
      'data-slot',
      'inner-sidebar-nav-item',
    )
    expect(activeBtn.closest('li')).toHaveClass('custom-li')
    expect(within(activeBtn).getByText('Getting started')).toHaveClass(
      'min-w-0',
      'flex-1',
      'truncate',
    )
    expect(within(activeBtn).getByText('v3')).toHaveClass('ml-auto', 'shrink-0')

    await user.click(activeBtn)
    expect(onSelect).toHaveBeenCalledTimes(1)

    const submitBtn = screen.getByRole('button', { name: 'Submit action' })
    expect(submitBtn).toHaveAttribute('type', 'submit')
    expect(submitBtn).toHaveAttribute('data-size', 'sm')
    expect(submitBtn).not.toHaveAttribute('data-active')
    expect(submitBtn).not.toHaveAttribute('aria-current')
    expect(submitBtn).toHaveClass(
      'h-7',
      'text-xs',
      'bg-background',
      'custom-btn',
    )

    const disabledBtn = screen.getByRole('button', { name: 'Disabled item' })
    expect(disabledBtn).toBeDisabled()
    expect(disabledBtn).toHaveClass(
      'disabled:pointer-events-none',
      'disabled:opacity-50',
    )

    const downloadLink = screen.getByRole('link', { name: 'Download manual' })
    expect(downloadLink).toHaveAttribute('href', '/manual.pdf')
    expect(downloadLink).toHaveAttribute('download')
    expect(downloadLink).not.toHaveAttribute('type')
    expect(downloadLink).toHaveAttribute('data-active')
    expect(downloadLink).toHaveAttribute('aria-current', 'step')

    const falseAriaCurrentBtn = screen.getByRole('button', {
      name: 'Active without page state',
    })
    expect(falseAriaCurrentBtn).toHaveAttribute('data-active')
    expect(falseAriaCurrentBtn).toHaveAttribute('aria-current', 'false')
  })

  test('renders multiple labeled groups with SidebarGroupLabel and aria-labelledby wiring without SidebarProvider', () => {
    render(
      <InnerSidebarNav aria-label="Help Center">
        <InnerSidebarNavGroup
          label="Getting started"
          labelClassName="custom-label"
        >
          <InnerSidebarNavItem isActive>
            <span>Quickstart</span>
          </InnerSidebarNavItem>
        </InnerSidebarNavGroup>
        <InnerSidebarNavGroup label="Reference">
          <InnerSidebarNavItem>
            <span>Shortcuts</span>
          </InnerSidebarNavItem>
        </InnerSidebarNavGroup>
      </InnerSidebarNav>,
    )

    const nav = screen.getByRole('navigation', { name: 'Help Center' })
    const guidesList = within(nav).getByRole('list', {
      name: 'Getting started',
    })
    const refList = within(nav).getByRole('list', { name: 'Reference' })

    const guidesLabelId = guidesList.getAttribute('aria-labelledby')
    const refLabelId = refList.getAttribute('aria-labelledby')
    expect(guidesLabelId).toBeTruthy()
    expect(refLabelId).toBeTruthy()
    expect(guidesLabelId).not.toBe(refLabelId)

    const guidesLabel = screen.getByText('Getting started')
    expect(guidesLabel).toHaveAttribute('id', guidesLabelId)
    expect(guidesLabel).toHaveAttribute('data-slot', 'sidebar-group-label')
    expect(guidesLabel).toHaveClass('custom-label')
    expect(guidesLabel).not.toHaveAttribute('aria-hidden')
    expect(guidesLabel).not.toHaveAttribute('inert')

    const refLabel = screen.getByText('Reference')
    expect(refLabel).toHaveAttribute('id', refLabelId)
    expect(refLabel).toHaveAttribute('data-slot', 'sidebar-group-label')
    expect(
      within(guidesList).getByRole('button', { name: 'Quickstart' }),
    ).toBeVisible()
    expect(
      within(refList).getByRole('button', { name: 'Shortcuts' }),
    ).toBeVisible()
  })
})

describe('InnerSidebarPane', () => {
  function renderPane() {
    return render(
      <InnerSidebarLayout>
        <InnerSidebar aria-label="Navigation">
          <nav>Links</nav>
        </InnerSidebar>
        <InnerSidebarPane data-testid="pane">
          <InnerSidebarPaneHeader data-testid="pane-header">
            <InnerSidebarTopBar data-testid="top-bar">
              <span>Tools</span>
              <span>Actions</span>
            </InnerSidebarTopBar>
          </InnerSidebarPaneHeader>
          <div className="flex min-h-0 flex-1">
            <InnerSidebarScrollArea data-testid="left-scroll">
              Text
            </InnerSidebarScrollArea>
            <InnerSidebarScrollArea data-testid="right-scroll">
              Original
            </InnerSidebarScrollArea>
          </div>
          <InnerSidebarPaneDock data-testid="dock">
            Findings
          </InnerSidebarPaneDock>
        </InnerSidebarPane>
      </InnerSidebarLayout>,
    )
  }

  test('puts one bar over the scroll areas: edge to edge, with a bottom border, outside every scroll', () => {
    renderPane()

    const pane = screen.getByTestId('pane')
    expect(pane).toHaveAttribute('data-slot', 'inner-sidebar-pane')
    expect(pane).toHaveClass(
      'flex',
      'min-w-0',
      'flex-1',
      'flex-col',
      'lg:min-h-0',
      'lg:overflow-hidden',
    )

    const header = screen.getByTestId('pane-header')
    expect(header).toHaveAttribute('data-slot', 'inner-sidebar-pane-header')
    expect(header).toHaveClass(
      'shrink-0',
      'bg-background',
      'max-lg:sticky',
      'max-lg:top-0',
      'max-lg:-mx-6',
      'md:max-lg:-mx-8',
    )

    const bar = screen.getByTestId('top-bar')
    expect(bar).toHaveAttribute('data-slot', 'inner-sidebar-top-bar')
    expect(bar).toHaveClass('flex', 'flex-wrap', 'justify-between', 'border-b')
    expect(bar.className).not.toMatch(/rounded|shadow|\bm-|\bmx-|\bmt-/)

    for (const id of ['left-scroll', 'right-scroll']) {
      const area = screen.getByTestId(id)
      expect(area).toHaveAttribute('data-slot', 'inner-sidebar-scroll-area')
      expect(area).toHaveClass(
        'min-h-0',
        'flex-1',
        'lg:overflow-y-auto',
        'lg:overscroll-contain',
      )
      expect(area).not.toContainElement(bar)
    }

    const dock = screen.getByTestId('dock')
    expect(dock).toHaveAttribute('data-slot', 'inner-sidebar-pane-dock')
    expect(dock).toHaveClass('shrink-0', 'max-lg:sticky', 'max-lg:bottom-0')
  })

  test('forwards its refs and clears them when it unmounts', () => {
    const paneRef = createRef<HTMLDivElement>()
    const headerRef = createRef<HTMLDivElement>()
    const dockNodes: Array<HTMLDivElement | null> = []
    const { unmount } = render(
      <InnerSidebarLayout>
        <InnerSidebarPane ref={paneRef} data-testid="pane">
          <InnerSidebarPaneHeader ref={headerRef} data-testid="pane-header">
            <InnerSidebarTopBar>Bar</InnerSidebarTopBar>
          </InnerSidebarPaneHeader>
          <InnerSidebarPaneDock
            ref={(node) => {
              dockNodes.push(node)
            }}
            data-testid="dock"
          >
            List
          </InnerSidebarPaneDock>
        </InnerSidebarPane>
      </InnerSidebarLayout>,
    )
    expect(paneRef.current).toBe(screen.getByTestId('pane'))
    expect(headerRef.current).toBe(screen.getByTestId('pane-header'))
    expect(dockNodes.at(-1)).toBe(screen.getByTestId('dock'))

    unmount()

    expect(paneRef.current).toBeNull()
    expect(headerRef.current).toBeNull()
    expect(dockNodes.at(-1)).toBeNull()
  })

  test('reports what its sticky header and docks cover, and sets it as CSS variables', () => {
    let measure: () => void = () => undefined
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          measure = callback
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    const onInsetsChange = vi.fn()
    const { unmount } = render(
      <InnerSidebarLayout>
        <InnerSidebarPane data-testid="pane" onInsetsChange={onInsetsChange}>
          <InnerSidebarPaneHeader data-testid="pane-header">
            <InnerSidebarTopBar>Bar</InnerSidebarTopBar>
          </InnerSidebarPaneHeader>
          <InnerSidebarScrollArea>Text</InnerSidebarScrollArea>
          <InnerSidebarPaneDock data-testid="dock">List</InnerSidebarPaneDock>
        </InnerSidebarPane>
      </InnerSidebarLayout>,
    )

    const pane = screen.getByTestId('pane')
    expect(pane.style.getPropertyValue('--inner-sidebar-pane-inset-top')).toBe(
      '0px',
    )
    expect(
      pane.style.getPropertyValue('--inner-sidebar-pane-inset-bottom'),
    ).toBe('0px')
    expect(onInsetsChange).not.toHaveBeenCalled()

    const header = screen.getByTestId('pane-header')
    header.style.position = 'sticky'
    header.style.top = '56px'
    Object.defineProperty(header, 'offsetHeight', { value: 48 })
    const dock = screen.getByTestId('dock')
    dock.style.position = 'sticky'
    dock.style.bottom = '0px'
    Object.defineProperty(dock, 'offsetHeight', { value: 200 })
    act(() => measure())

    expect(onInsetsChange).toHaveBeenLastCalledWith({ top: 104, bottom: 200 })
    expect(pane.style.getPropertyValue('--inner-sidebar-pane-inset-top')).toBe(
      '104px',
    )
    expect(
      pane.style.getPropertyValue('--inner-sidebar-pane-inset-bottom'),
    ).toBe('200px')

    // Re-measuring unchanged sizes does not re-emit onInsetsChange.
    act(() => measure())
    expect(onInsetsChange).toHaveBeenCalledTimes(1)
    unmount()
  })

  test('remeasures insets when sticky header offset changes without a box resize', async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    const onInsetsChange = vi.fn()
    render(
      <InnerSidebarLayout>
        <InnerSidebarPane data-testid="pane" onInsetsChange={onInsetsChange}>
          <InnerSidebarPaneHeader
            data-testid="pane-header"
            style={{ position: 'sticky', top: '0px' }}
          >
            <InnerSidebarTopBar>Bar</InnerSidebarTopBar>
          </InnerSidebarPaneHeader>
          <InnerSidebarScrollArea>Text</InnerSidebarScrollArea>
        </InnerSidebarPane>
      </InnerSidebarLayout>,
    )

    const pane = screen.getByTestId('pane')
    const header = screen.getByTestId('pane-header')
    Object.defineProperty(header, 'offsetHeight', {
      configurable: true,
      value: 48,
    })

    // Trigger initial sticky measurement at top: 0px (48px total cover) without ResizeObserver.
    header.style.top = '0px'
    header.className = `${header.className} sticky-ready`
    await waitFor(() => {
      expect(
        pane.style.getPropertyValue('--inner-sidebar-pane-inset-top'),
      ).toBe('48px')
    })
    expect(onInsetsChange).toHaveBeenLastCalledWith({ top: 48, bottom: 0 })

    // Changing only `top` (leaving offsetHeight at 48) remeasures to 104px.
    header.style.top = '56px'
    await waitFor(() => {
      expect(
        pane.style.getPropertyValue('--inner-sidebar-pane-inset-top'),
      ).toBe('104px')
    })
    expect(onInsetsChange).toHaveBeenLastCalledWith({ top: 104, bottom: 0 })
  })
})

function TestDocsShellLayout({
  config,
}: {
  readonly config: ReturnType<typeof defineAppConfig>
}) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  return (
    <AppShell pathname={pathname} config={config}>
      <Outlet />
    </AppShell>
  )
}

function TestDocsSplitLayout() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  return (
    <InnerSidebarLayout data-testid="docs-split">
      <InnerSidebar aria-label="Docs navigation">
        <InnerSidebarNav aria-label="Docs sections">
          <InnerSidebarNavGroup label="Guides">
            <InnerSidebarNavItem
              isActive={pathname === '/docs/intro'}
              render={<NavigationLink to="/docs/intro" />}
            >
              <FileTextIcon aria-hidden="true" />
              <span>Introduction</span>
            </InnerSidebarNavItem>
            <InnerSidebarNavItem
              isActive={pathname === '/docs/api'}
              render={<NavigationLink to="/docs/api" />}
            >
              <FileTextIcon aria-hidden="true" />
              <span>API reference</span>
            </InnerSidebarNavItem>
          </InnerSidebarNavGroup>
        </InnerSidebarNav>
      </InnerSidebar>
      <InnerSidebarContent scrollResetKey={pathname}>
        <Outlet />
      </InnerSidebarContent>
    </InnerSidebarLayout>
  )
}

describe('AppShell coordination and persistent sidebar across child routes', () => {
  function createDocsRouter(options?: {
    readonly online?: boolean
    readonly collapsible?: 'icon' | 'offcanvas'
    readonly showBreadcrumbs?: boolean
  }) {
    const docsModule = defineModule({
      id: 'docs',
      label: 'Docs',
      path: '/docs/intro',
      icon: 'file-text',
      navGroup: 'primary',
    })

    const testConfig = defineAppConfig({
      name: 'Test App',
      tagline: 'Workspace',
      storagePrefix: 'inner-sidebar-test',
      sidebar: {
        variant: 'inset',
        collapsible: options?.collapsible ?? 'icon',
      },
      header: {
        showBreadcrumbs: options?.showBreadcrumbs ?? false,
        commandPalettePlacement: 'sidebar',
      },
      modules: [docsModule],
    })

    const services = createTestServices({ online: options?.online })

    const rootRoute = createRootRoute({
      component: () => <TestDocsShellLayout config={testConfig} />,
    })
    const docsRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/docs',
      component: TestDocsSplitLayout,
    })
    const introRoute = createRoute({
      getParentRoute: () => docsRoute,
      path: '/intro',
      component: () => <h1>Introduction</h1>,
    })
    const apiRoute = createRoute({
      getParentRoute: () => docsRoute,
      path: '/api',
      component: () => <h1>API reference</h1>,
    })

    const routeTree = rootRoute.addChildren([
      docsRoute.addChildren([introRoute, apiRoute]),
    ])
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ['/docs/intro'] }),
      scrollRestoration: true,
      scrollToTopSelectors: appRouter.options.scrollToTopSelectors,
    })

    return { services, router }
  }

  test('exposes semantic AppShell hooks, resets content scroll on forward navigation with scrollRestoration enabled, and restores it on back navigation while keeping InnerSidebar scroll intact', async () => {
    const user = userEvent.setup()
    const { services, router } = createDocsRouter({ online: true })

    render(
      <AppProviders services={services}>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Introduction' }),
    ).toBeVisible()

    const main = screen.getByTestId('app-shell-main')
    expect(main).toHaveAttribute('data-slot', 'app-shell-main')
    const mainInner = main.firstElementChild as HTMLElement
    expect(mainInner).toHaveAttribute('data-slot', 'app-shell-main-inner')
    expect(mainInner).not.toHaveAttribute('data-floating-clearance')

    const aside = screen.getByRole('complementary', {
      name: 'Docs navigation',
    })
    const content = screen
      .getByTestId('docs-split')
      .querySelector<HTMLElement>('[data-slot="inner-sidebar-content"]')
    expect(content).not.toBeNull()
    if (!content) return

    const introLink = screen.getByRole('link', { name: 'Introduction' })
    const apiLink = screen.getByRole('link', { name: 'API reference' })
    expect(introLink).toHaveAttribute('aria-current', 'page')
    expect(introLink).toHaveAttribute('data-active')
    expect(introLink).not.toHaveAttribute('type')
    expect(apiLink).not.toHaveAttribute('aria-current')

    aside.scrollTop = 140
    content.scrollTop = 360
    fireEvent.scroll(content)

    await user.click(apiLink)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'API reference' }),
    ).toBeVisible()
    await waitFor(() => {
      expect(content.scrollTop).toBe(0)
    })
    expect(apiLink).toHaveAttribute('aria-current', 'page')
    expect(apiLink).toHaveAttribute('data-active')
    expect(introLink).not.toHaveAttribute('aria-current')
    expect(introLink).not.toHaveAttribute('data-active')
    expect(aside.scrollTop).toBe(140)

    // Back navigation restores the previous route's InnerSidebarContent scroll
    // while keeping InnerSidebar's independent scroll position intact.
    router.history.back()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Introduction' }),
    ).toBeVisible()
    await waitFor(() => {
      expect(content.scrollTop).toBe(360)
    })
    expect(aside.scrollTop).toBe(140)
  })

  test('keeps InnerSidebarNavGroup labels visible and interactive when the outer AppSidebar is icon-collapsed', async () => {
    const user = userEvent.setup()
    const { services, router } = createDocsRouter({
      online: true,
      collapsible: 'icon',
    })

    render(
      <AppProviders services={services}>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Introduction' }),
    ).toBeVisible()

    // Collapse the outer AppSidebar into icon-rail mode.
    await user.click(screen.getByTestId('sidebar-footer-toggle'))
    const outerSidebar = document.querySelector('[data-slot="sidebar"]')
    expect(outerSidebar).toHaveAttribute('data-state', 'collapsed')
    expect(outerSidebar).toHaveAttribute('data-collapsible', 'icon')

    // Outer sidebar's own group label becomes hidden/inert in icon mode...
    const outerGroupLabel = outerSidebar?.querySelector(
      '[data-slot="sidebar-group-label"]',
    )
    expect(outerGroupLabel).toHaveAttribute('aria-hidden', 'true')
    expect(outerGroupLabel).toHaveAttribute('inert')

    // ...while InnerSidebarNavGroup's label stays visible and interactive.
    const docsNav = screen.getByRole('navigation', { name: 'Docs sections' })
    const innerGroupLabel = within(docsNav).getByText('Guides')
    expect(innerGroupLabel).toHaveAttribute('data-slot', 'sidebar-group-label')
    expect(innerGroupLabel).toBeVisible()
    expect(innerGroupLabel).not.toHaveAttribute('aria-hidden')
    expect(innerGroupLabel).not.toHaveAttribute('inert')
    expect(innerGroupLabel).not.toHaveAttribute('tabindex', '-1')

    const guidesList = within(docsNav).getByRole('list', { name: 'Guides' })
    expect(guidesList).toHaveAttribute(
      'aria-labelledby',
      innerGroupLabel.getAttribute('id'),
    )

    await user.click(
      within(guidesList).getByRole('link', { name: 'API reference' }),
    )
    expect(
      await screen.findByRole('heading', { level: 1, name: 'API reference' }),
    ).toBeVisible()
  })

  test('sets data-floating-clearance on app-shell-main-inner when floating chrome is shown and clears it when header is visible', async () => {
    const offline = createDocsRouter({ online: false, showBreadcrumbs: false })
    const { unmount } = render(
      <AppProviders services={offline.services}>
        <RouterProvider router={offline.router} />
      </AppProviders>,
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Introduction' }),
    ).toBeVisible()
    const offlineMainInner =
      screen.getByTestId('app-shell-main').firstElementChild
    expect(offlineMainInner).toHaveAttribute(
      'data-slot',
      'app-shell-main-inner',
    )
    expect(offlineMainInner).toHaveAttribute('data-floating-clearance', '')
    unmount()

    const withHeader = createDocsRouter({
      online: false,
      showBreadcrumbs: true,
    })
    render(
      <AppProviders services={withHeader.services}>
        <RouterProvider router={withHeader.router} />
      </AppProviders>,
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Introduction' }),
    ).toBeVisible()
    const headerMainInner =
      screen.getByTestId('app-shell-main').firstElementChild
    expect(headerMainInner).toHaveAttribute('data-slot', 'app-shell-main-inner')
    expect(headerMainInner).not.toHaveAttribute('data-floating-clearance')
  })

  test('remeasures InnerSidebarPane sticky insets when AppShell dynamically toggles data-floating-clearance on online/offline transitions', async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )

    let online = true
    const listeners = new Set<(next: boolean) => void>()
    const setOnline = (next: boolean) => {
      online = next
      for (const listener of listeners) {
        listener(next)
      }
    }

    const services = createTestServices({
      connectivity: {
        isOnline: () => online,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
      },
    })

    const paneConfig = defineAppConfig({
      name: 'Test App',
      tagline: 'Workspace',
      storagePrefix: 'inner-sidebar-clearance-test',
      sidebar: { variant: 'inset', collapsible: 'icon' },
      header: { showBreadcrumbs: false, commandPalettePlacement: 'sidebar' },
      modules: [
        defineModule({
          id: 'docs',
          label: 'Docs',
          path: '/',
          icon: 'file-text',
          navGroup: 'primary',
        }),
      ],
    })

    const onInsetsChange = vi.fn()
    const originalGetComputedStyle = window.getComputedStyle
    const computedStyleSpy = vi
      .spyOn(window, 'getComputedStyle')
      .mockImplementation((el, pseudo) => {
        if (
          el instanceof HTMLElement &&
          el.dataset.slot === 'inner-sidebar-pane-header'
        ) {
          const hasClearance = Boolean(
            el.closest(
              '[data-slot="app-shell-main-inner"][data-floating-clearance]',
            ),
          )
          return {
            position: 'sticky',
            top: hasClearance ? '56px' : '0px',
            bottom: 'auto',
          } as CSSStyleDeclaration
        }
        return originalGetComputedStyle(el, pseudo)
      })

    const rootRoute = createRootRoute({
      component: () => (
        <AppShell pathname="/" config={paneConfig}>
          <InnerSidebarLayout>
            <InnerSidebarPane
              data-testid="dynamic-pane"
              onInsetsChange={onInsetsChange}
            >
              <InnerSidebarPaneHeader data-testid="dynamic-header">
                <InnerSidebarTopBar>Tools</InnerSidebarTopBar>
              </InnerSidebarPaneHeader>
              <InnerSidebarScrollArea>Document</InnerSidebarScrollArea>
            </InnerSidebarPane>
          </InnerSidebarLayout>
        </AppShell>
      ),
    })
    const router = createRouter({
      routeTree: rootRoute,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })

    try {
      render(
        <AppProviders services={services}>
          <RouterProvider router={router} />
        </AppProviders>,
      )

      const pane = await screen.findByTestId('dynamic-pane')
      const header = screen.getByTestId('dynamic-header')
      Object.defineProperty(header, 'offsetHeight', {
        configurable: true,
        value: 48,
      })

      // Go offline -> AppShell adds data-floating-clearance without resizing the header.
      act(() => setOnline(false))
      await waitFor(() => {
        expect(
          pane.style.getPropertyValue('--inner-sidebar-pane-inset-top'),
        ).toBe('104px')
      })
      expect(onInsetsChange).toHaveBeenLastCalledWith({ top: 104, bottom: 0 })

      // Go back online -> AppShell removes data-floating-clearance and insets drop back to 48px.
      act(() => setOnline(true))
      await waitFor(() => {
        expect(
          pane.style.getPropertyValue('--inner-sidebar-pane-inset-top'),
        ).toBe('48px')
      })
      expect(onInsetsChange).toHaveBeenLastCalledWith({ top: 48, bottom: 0 })
    } finally {
      computedStyleSpy.mockRestore()
    }
  })

  test('collapses InnerSidebar into a mobile drawer on < lg with TanStack Router links, closes on selection, and updates active trigger label', async () => {
    setViewportWidth(390)
    const user = userEvent.setup()
    const { services, router } = createDocsRouter({ online: true })

    render(
      <AppProviders services={services}>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Introduction' }),
    ).toBeVisible()

    // Inline desktop aside is replaced by a compact mobile trigger bar.
    expect(
      document.querySelector('[data-slot="inner-sidebar-aside"]'),
    ).toBeNull()
    const mobileBar = document.querySelector<HTMLElement>(
      '[data-slot="inner-sidebar-mobile-bar"]',
    )
    expect(mobileBar).not.toBeNull()
    expect(mobileBar).toHaveAttribute('data-side', 'left')
    expect(mobileBar).toHaveAttribute('data-mobile-behavior', 'drawer')
    expect(mobileBar).toHaveAttribute('aria-label', 'Docs navigation')

    const trigger = within(mobileBar as HTMLElement).getByRole('button', {
      name: 'Introduction',
    })
    expect(trigger).toHaveAttribute('data-slot', 'inner-sidebar-mobile-trigger')

    // Sidebar items are not mounted until the drawer opens.
    expect(screen.queryByRole('link', { name: 'API reference' })).toBeNull()

    await user.click(trigger)

    const drawer = await screen.findByRole('dialog', {
      name: 'Docs navigation',
    })
    expect(drawer).toHaveAttribute('data-slot', 'sheet-content')
    expect(drawer).toHaveAttribute('data-side', 'left')

    const apiLink = within(drawer).getByRole('link', { name: 'API reference' })
    await user.click(apiLink)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'API reference' }),
    ).toBeVisible()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(
      within(mobileBar as HTMLElement).getByRole('button', {
        name: 'API reference',
      }),
    ).toBeVisible()
  })
})

function InteractiveMobileDocs({
  onSelectSection,
  onSelectDisabled,
}: {
  readonly onSelectSection: (section: 'overview' | 'billing') => void
  readonly onSelectDisabled: () => void
}) {
  const [active, setActive] = useState<'overview' | 'billing'>('overview')
  return (
    <InnerSidebarLayout>
      <InnerSidebar aria-label="Workspace sections">
        <InnerSidebarNav aria-label="Sections">
          <InnerSidebarNavGroup label="General">
            <InnerSidebarNavItem
              isActive={active === 'overview'}
              onClick={() => {
                setActive('overview')
                onSelectSection('overview')
              }}
            >
              <FileTextIcon aria-hidden="true" />
              <span>Overview</span>
            </InnerSidebarNavItem>
            <InnerSidebarNavItem
              isActive={active === 'billing'}
              onClick={() => {
                setActive('billing')
                onSelectSection('billing')
              }}
            >
              <FileTextIcon aria-hidden="true" />
              <span>Billing</span>
            </InnerSidebarNavItem>
            <InnerSidebarNavItem disabled onClick={onSelectDisabled}>
              <span>Archived</span>
            </InnerSidebarNavItem>
            <InnerSidebarNavItem
              aria-disabled="true"
              render={<a href="#locked" aria-disabled="true" />}
              onClick={(event) => event.preventDefault()}
            >
              <span>Locked</span>
            </InnerSidebarNavItem>
          </InnerSidebarNavGroup>
        </InnerSidebarNav>
      </InnerSidebar>
      <InnerSidebarContent>
        <h1>{active}</h1>
      </InnerSidebarContent>
    </InnerSidebarLayout>
  )
}

function ControlledMobileSidebar({
  label,
  mobileBehavior,
  itemLabel,
  onOpenChange,
}: {
  readonly label: string
  readonly mobileBehavior: 'drawer' | 'collapsible'
  readonly itemLabel: string
  readonly onOpenChange: (open: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <InnerSidebarLayout>
      <InnerSidebar
        aria-label={label}
        mobileBehavior={mobileBehavior}
        mobileOpen={open}
        onMobileOpenChange={(next) => {
          onOpenChange(next)
          setOpen(next)
        }}
      >
        <InnerSidebarNav>
          <InnerSidebarNavGroup>
            <InnerSidebarNavItem>
              <span>{itemLabel}</span>
            </InnerSidebarNavItem>
          </InnerSidebarNavGroup>
        </InnerSidebarNav>
      </InnerSidebar>
    </InnerSidebarLayout>
  )
}

describe('InnerSidebar responsive mobile modes', () => {
  test('auto-closes drawer on enabled InnerSidebarNavItem button click while preserving onClick and ignoring disabled items', async () => {
    setViewportWidth(390)
    const user = userEvent.setup()
    const onSelectSection = vi.fn()
    const onSelectDisabled = vi.fn()

    render(
      <InteractiveMobileDocs
        onSelectSection={onSelectSection}
        onSelectDisabled={onSelectDisabled}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Overview' })
    await user.click(trigger)

    const dialog = await screen.findByRole('dialog', {
      name: 'Workspace sections',
    })

    // Disabled and aria-disabled items do not close the drawer.
    await user.click(within(dialog).getByRole('button', { name: 'Archived' }))
    expect(onSelectDisabled).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeVisible()

    await user.click(within(dialog).getByRole('link', { name: 'Locked' }))
    expect(screen.getByRole('dialog')).toBeVisible()

    // Enabled item runs onClick, closes drawer, and updates trigger label.
    await user.click(within(dialog).getByRole('button', { name: 'Billing' }))
    expect(onSelectSection).toHaveBeenCalledWith('billing')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(screen.getByRole('button', { name: 'Billing' })).toBeVisible()
  })

  test('resolves mobile trigger label and drawer title precedence cleanly', async () => {
    setViewportWidth(390)
    const user = userEvent.setup()

    const { rerender } = render(
      <InnerSidebarLayout>
        <InnerSidebar
          aria-label="Documentation"
          mobileTitle="Docs Menu"
          mobileTriggerLabel="Jump to section"
        >
          <InnerSidebarNav>
            <InnerSidebarNavGroup>
              <InnerSidebarNavItem isActive>
                <span>Introduction</span>
              </InnerSidebarNavItem>
            </InnerSidebarNavGroup>
          </InnerSidebarNav>
        </InnerSidebar>
      </InnerSidebarLayout>,
    )

    const customTrigger = screen.getByRole('button', {
      name: 'Jump to section',
    })
    await user.click(customTrigger)
    expect(
      await screen.findByRole('dialog', { name: 'Docs Menu' }),
    ).toBeVisible()
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    // Icon-only active item falls back to item aria-label.
    rerender(
      <InnerSidebarLayout>
        <InnerSidebar mobileTitle="Tools">
          <InnerSidebarNav>
            <InnerSidebarNavGroup>
              <InnerSidebarNavItem isActive aria-label="Inspector">
                <FileTextIcon aria-hidden="true" />
              </InnerSidebarNavItem>
            </InnerSidebarNavGroup>
          </InnerSidebarNav>
        </InnerSidebar>
      </InnerSidebarLayout>,
    )
    expect(screen.getByRole('button', { name: 'Inspector' })).toBeVisible()

    // Non-nav content without aria-label or mobileTitle falls back to "Navigation".
    rerender(
      <InnerSidebarLayout>
        <InnerSidebar>
          <div>Custom sidebar content</div>
        </InnerSidebar>
      </InnerSidebarLayout>,
    )
    const fallbackTrigger = screen.getByRole('button', { name: 'Navigation' })
    await user.click(fallbackTrigger)
    expect(
      await screen.findByRole('dialog', { name: 'Navigation' }),
    ).toBeVisible()
  })

  test('supports mobileBehavior="collapsible" with inline expand/collapse and auto-close on item selection', async () => {
    setViewportWidth(390)
    const user = userEvent.setup()
    const onSelect = vi.fn()

    render(
      <InnerSidebarLayout>
        <InnerSidebar
          aria-label="Guide navigation"
          mobileBehavior="collapsible"
        >
          <InnerSidebarNav>
            <InnerSidebarNavGroup label="Guides">
              <InnerSidebarNavItem isActive onClick={() => onSelect('intro')}>
                <span>Introduction</span>
              </InnerSidebarNavItem>
              <InnerSidebarNavItem onClick={() => onSelect('setup')}>
                <span>Setup</span>
              </InnerSidebarNavItem>
            </InnerSidebarNavGroup>
          </InnerSidebarNav>
        </InnerSidebar>
        <InnerSidebarContent>
          <div>Content</div>
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )

    const bar = screen.getByRole('complementary', { name: 'Guide navigation' })
    expect(bar).toHaveAttribute('data-slot', 'inner-sidebar-mobile-bar')
    expect(bar).toHaveAttribute('data-mobile-behavior', 'collapsible')

    const trigger = within(bar).getByRole('button', { name: 'Introduction' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Setup' })).toBeNull()

    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const panel = bar.querySelector('[data-slot="inner-sidebar-mobile-panel"]')
    expect(panel).not.toBeNull()
    expect(within(bar).getByRole('button', { name: 'Setup' })).toBeVisible()

    // Selecting an item runs onClick and collapses the inline panel.
    await user.click(within(bar).getByRole('button', { name: 'Setup' }))
    expect(onSelect).toHaveBeenCalledWith('setup')
    await waitFor(() => {
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
    })
    expect(screen.queryByRole('button', { name: 'Setup' })).toBeNull()
  })

  test('supports mobileBehavior="stacked" on InnerSidebarLayout or individual InnerSidebar, and independent left/right sidebars', async () => {
    setViewportWidth(390)
    const user = userEvent.setup()

    const { rerender } = render(
      <InnerSidebarLayout mobileBehavior="stacked">
        <InnerSidebar side="left" aria-label="Left stacked">
          <div>Always visible left</div>
        </InnerSidebar>
        <InnerSidebarContent>
          <div>Body</div>
        </InnerSidebarContent>
        <InnerSidebar
          side="right"
          aria-label="Right drawer"
          mobileBehavior="drawer"
        >
          <div>Inspector details</div>
        </InnerSidebar>
      </InnerSidebarLayout>,
    )

    const leftAside = screen.getByRole('complementary', {
      name: 'Left stacked',
    })
    expect(leftAside).toHaveAttribute('data-slot', 'inner-sidebar-aside')
    expect(within(leftAside).getByText('Always visible left')).toBeVisible()

    const rightBar = screen.getByRole('complementary', {
      name: 'Right drawer',
    })
    expect(rightBar).toHaveAttribute('data-slot', 'inner-sidebar-mobile-bar')
    expect(rightBar).toHaveAttribute('data-side', 'right')
    expect(rightBar).toHaveClass('border-t', 'pt-3')

    await user.click(
      within(rightBar).getByRole('button', { name: 'Right drawer' }),
    )
    const rightSheet = await screen.findByRole('dialog', {
      name: 'Right drawer',
    })
    expect(rightSheet).toHaveAttribute('data-side', 'right')
    expect(within(rightSheet).getByText('Inspector details')).toBeVisible()

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    // Simultaneous left + right drawers operate independently.
    rerender(
      <InnerSidebarLayout>
        <InnerSidebar side="left" aria-label="Left nav">
          <div>Left content</div>
        </InnerSidebar>
        <InnerSidebarContent>
          <div>Body</div>
        </InnerSidebarContent>
        <InnerSidebar side="right" aria-label="Right panel">
          <div>Right content</div>
        </InnerSidebar>
      </InnerSidebarLayout>,
    )

    await user.click(screen.getByRole('button', { name: 'Left nav' }))
    const leftSheet = await screen.findByRole('dialog', { name: 'Left nav' })
    expect(leftSheet).toHaveAttribute('data-side', 'left')
    expect(within(leftSheet).getByText('Left content')).toBeVisible()
    expect(screen.queryByText('Right content')).toBeNull()
  })

  test('supports controlled mobileOpen and onMobileOpenChange in drawer and collapsible modes', async () => {
    setViewportWidth(390)
    const user = userEvent.setup()
    const onOpenChange = vi.fn()

    const { unmount } = render(
      <ControlledMobileSidebar
        label="Controlled drawer"
        mobileBehavior="drawer"
        itemLabel="Item A"
        onOpenChange={onOpenChange}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Controlled drawer' }))
    expect(onOpenChange).toHaveBeenLastCalledWith(true)
    const dialog = await screen.findByRole('dialog', {
      name: 'Controlled drawer',
    })

    await user.click(within(dialog).getByRole('button', { name: 'Item A' }))
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    unmount()

    const onCollapsibleOpenChange = vi.fn()
    render(
      <ControlledMobileSidebar
        label="Controlled collapsible"
        mobileBehavior="collapsible"
        itemLabel="Item B"
        onOpenChange={onCollapsibleOpenChange}
      />,
    )
    const collapsibleTrigger = screen.getByRole('button', {
      name: 'Controlled collapsible',
    })
    await user.click(collapsibleTrigger)
    expect(onCollapsibleOpenChange).toHaveBeenLastCalledWith(true)
    expect(screen.getByRole('button', { name: 'Item B' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Item B' }))
    expect(onCollapsibleOpenChange).toHaveBeenLastCalledWith(false)
    await waitFor(() => {
      expect(collapsibleTrigger).toHaveAttribute('aria-expanded', 'false')
    })
  })

  test('responds to window resize events when matchMedia returns default stub values', async () => {
    setViewportWidth(1280)

    render(
      <InnerSidebarLayout>
        <InnerSidebar aria-label="Resize nav">
          <div>Sidebar items</div>
        </InnerSidebar>
      </InnerSidebarLayout>,
    )

    expect(
      document.querySelector('[data-slot="inner-sidebar-aside"]'),
    ).not.toBeNull()
    expect(
      document.querySelector('[data-slot="inner-sidebar-mobile-bar"]'),
    ).toBeNull()

    act(() => {
      setViewportWidth(390)
      window.dispatchEvent(new Event('resize'))
    })
    await waitFor(() => {
      expect(
        document.querySelector('[data-slot="inner-sidebar-mobile-bar"]'),
      ).not.toBeNull()
    })
    expect(
      document.querySelector('[data-slot="inner-sidebar-aside"]'),
    ).toBeNull()
  })

  test('switches cleanly across the lg breakpoint without duplicate child mounts and resets uncontrolled open state', async () => {
    const media = createControllableMatchMedia(true)
    // Simulate custom root font size where matchMedia('(width < 64rem)') is true
    // even though innerWidth is 1100.
    setViewportWidth(1100)
    const user = userEvent.setup()

    render(
      <InnerSidebarLayout>
        <InnerSidebar aria-label="Responsive nav">
          <div id="unique-sidebar-child">Sidebar body</div>
        </InnerSidebar>
        <InnerSidebarContent>
          <div>Main</div>
        </InnerSidebarContent>
      </InnerSidebarLayout>,
    )

    // Starts in mobile drawer mode with child unmounted.
    expect(document.querySelectorAll('#unique-sidebar-child')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Responsive nav' }))
    expect(
      await screen.findByRole('dialog', { name: 'Responsive nav' }),
    ).toBeVisible()
    expect(document.querySelectorAll('#unique-sidebar-child')).toHaveLength(1)

    // Crossing up to desktop (>= 64rem) unmounts the Sheet and renders desktop aside once.
    act(() => {
      media.setBelowLg(false)
    })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(
      document.querySelector('[data-slot="inner-sidebar-aside"]'),
    ).not.toBeNull()
    expect(document.querySelectorAll('#unique-sidebar-child')).toHaveLength(1)

    // Crossing back down to < lg stays cleanly closed (uncontrolled open was reset).
    act(() => {
      media.setBelowLg(true)
    })
    await waitFor(() => {
      expect(
        document.querySelector('[data-slot="inner-sidebar-mobile-bar"]'),
      ).not.toBeNull()
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelectorAll('#unique-sidebar-child')).toHaveLength(0)
  })

  test('defines glass palette, forced-colors, and macOS traffic-light clearance hooks in src/theme/adapters/shadcn.css', () => {
    expect(shadcnAdapterCss).toContain(
      'html[data-palette="glass"] [data-slot="inner-sidebar-mobile-bar"]',
    )
    const forcedColorsBlock = shadcnAdapterCss.slice(
      shadcnAdapterCss.indexOf('@media (forced-colors: active)'),
    )
    expect(forcedColorsBlock).toContain(
      '[data-slot="inner-sidebar-mobile-bar"]',
    )

    expect(shadcnAdapterCss).toMatch(
      /body:has\(\s*\[data-slot="sidebar-wrapper"\]\[data-macos-window-chrome\]:not\(\s*\[data-macos-fullscreen\]\s*\)\s*\)\s*\[data-inner-sidebar-drawer\]\[data-side="left"\]\s*>\s*\[data-slot="sheet-header"\]\s*\{\s*padding-top:\s*calc\(var\(--macos-safe-top\)\s*\+\s*1rem\);/,
    )
    expect(shadcnAdapterCss).toMatch(
      /body:has\(\s*\[data-slot="sidebar-wrapper"\]\[data-macos-window-chrome\]:not\(\s*\[data-macos-fullscreen\]\s*\)\s*\)\s*\[data-inner-sidebar-drawer\]\[data-side="left"\]\s*>\s*\[data-slot="sheet-close"\]\s*\{\s*top:\s*calc\(var\(--macos-safe-top\)\s*\+\s*0\.75rem\);/,
    )
  })

  test('stacks inner-sidebar-mobile-bar above sticky InnerSidebarPaneHeader (z-10) and below AppShell floating controls (z-20) in drawer and collapsible modes', () => {
    setViewportWidth(390)

    const { rerender } = render(
      <InnerSidebarLayout>
        <InnerSidebar aria-label="Workspace nav" mobileBehavior="drawer">
          <InnerSidebarNav>
            <InnerSidebarNavGroup>
              <InnerSidebarNavItem isActive>
                <span>Overview</span>
              </InnerSidebarNavItem>
            </InnerSidebarNavGroup>
          </InnerSidebarNav>
        </InnerSidebar>
        <InnerSidebarPane>
          <InnerSidebarPaneHeader data-testid="pane-header">
            <InnerSidebarTopBar>Tools</InnerSidebarTopBar>
          </InnerSidebarPaneHeader>
          <InnerSidebarScrollArea>Body</InnerSidebarScrollArea>
        </InnerSidebarPane>
      </InnerSidebarLayout>,
    )

    const drawerBar = screen.getByRole('complementary', {
      name: 'Workspace nav',
    })
    const paneHeader = screen.getByTestId('pane-header')
    expect(drawerBar).toHaveAttribute('data-slot', 'inner-sidebar-mobile-bar')
    expect(drawerBar).toHaveClass('relative', 'z-11')
    expect(paneHeader).toHaveClass('z-10')

    rerender(
      <InnerSidebarLayout>
        <InnerSidebar aria-label="Workspace nav" mobileBehavior="collapsible">
          <InnerSidebarNav>
            <InnerSidebarNavGroup>
              <InnerSidebarNavItem isActive>
                <span>Overview</span>
              </InnerSidebarNavItem>
            </InnerSidebarNavGroup>
          </InnerSidebarNav>
        </InnerSidebar>
        <InnerSidebarPane>
          <InnerSidebarPaneHeader data-testid="pane-header">
            <InnerSidebarTopBar>Tools</InnerSidebarTopBar>
          </InnerSidebarPaneHeader>
          <InnerSidebarScrollArea>Body</InnerSidebarScrollArea>
        </InnerSidebarPane>
      </InnerSidebarLayout>,
    )

    const collapsibleBar = screen.getByRole('complementary', {
      name: 'Workspace nav',
    })
    expect(collapsibleBar).toHaveAttribute(
      'data-slot',
      'inner-sidebar-mobile-bar',
    )
    expect(collapsibleBar).toHaveAttribute(
      'data-mobile-behavior',
      'collapsible',
    )
    expect(collapsibleBar).toHaveClass('relative', 'z-11')
  })
})
