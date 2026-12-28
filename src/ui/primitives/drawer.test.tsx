import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'

import { Button } from './button'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  DrawerTitle,
  DrawerTrigger,
} from './drawer'

describe('Drawer primitive', () => {
  test('opens a modal bottom drawer by default, closes via DrawerClose, and restores focus', async () => {
    const user = userEvent.setup()

    render(
      <Drawer>
        <DrawerTrigger render={<Button type="button" />}>
          Open Drawer
        </DrawerTrigger>
        <DrawerContent data-testid="drawer-popup">
          <DrawerHeader>
            <DrawerTitle>Pick a delivery time</DrawerTitle>
            <DrawerDescription>
              Choose a window for your order.
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex-1 overflow-y-auto p-4">Body content</div>
          <DrawerFooter>
            <DrawerClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>,
    )

    const trigger = screen.getByRole('button', { name: 'Open Drawer' })
    await user.click(trigger)

    const popup = await screen.findByTestId('drawer-popup')
    expect(popup).toBeVisible()
    expect(popup).toHaveAttribute('data-slot', 'drawer-popup')
    expect(popup).toHaveAttribute('data-swipe-direction', 'down')
    expect(popup).toHaveAttribute('data-swipe-axis', 'y')
    expect(popup).not.toHaveAttribute('data-snap-points')
    expect(popup.querySelector('[data-slot="drawer-swipe-handle"]')).toBeNull()

    const overlay = document.querySelector('[data-slot="drawer-overlay"]')
    expect(overlay).not.toBeNull()
    expect(overlay).not.toHaveAttribute('data-snap-points')
    expect(overlay).toHaveClass('overflow-hidden', 'overscroll-contain')

    const viewport = document.querySelector('[data-slot="drawer-viewport"]')
    expect(viewport).toHaveAttribute('data-modal', 'true')

    const content = popup.querySelector('[data-slot="drawer-content"]')
    expect(content).not.toBeNull()
    expect(content).toHaveClass(
      'overflow-x-hidden',
      'overflow-y-auto',
      'overscroll-contain',
      'motion-reduce:transition-none',
    )
    expect(popup).toHaveClass(
      'motion-reduce:transition-none',
      '[--drawer-inset:--spacing(2)]',
      '[--drawer-bleed-background:transparent]',
      'rounded-[min(var(--radius-4xl),24px)]',
      'border',
    )
    expect(overlay).toHaveClass('motion-reduce:transition-none')
    expect(content?.querySelector('[data-slot="drawer-header"]')).not.toBeNull()
    expect(content?.querySelector('[data-slot="drawer-title"]')).toHaveClass(
      'font-heading',
    )
    expect(
      content?.querySelector('[data-slot="drawer-description"]'),
    ).not.toBeNull()
    expect(content?.querySelector('[data-slot="drawer-footer"]')).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByTestId('drawer-popup')).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(trigger).toHaveFocus()
    })
  })

  test('renders a decorative swipe handle when showSwipeHandle is true', async () => {
    render(
      <Drawer open showSwipeHandle>
        <DrawerContent data-testid="handle-drawer">
          <DrawerHeader>
            <DrawerTitle>Swipeable</DrawerTitle>
          </DrawerHeader>
        </DrawerContent>
      </Drawer>,
    )

    const popup = await screen.findByTestId('handle-drawer')
    const handle = popup.querySelector('[data-slot="drawer-swipe-handle"]')
    expect(handle).not.toBeNull()
    expect(handle).toHaveAttribute('aria-hidden', 'true')
    expect(handle).toHaveClass('motion-reduce:transition-none')
  })

  test.each([
    ['down', 'y'],
    ['up', 'y'],
    ['left', 'x'],
    ['right', 'x'],
  ] as const)(
    'maps swipeDirection="%s" to data-swipe-axis="%s"',
    async (swipeDirection, expectedAxis) => {
      render(
        <Drawer open swipeDirection={swipeDirection}>
          <DrawerContent data-testid={`drawer-${swipeDirection}`}>
            <DrawerHeader>
              <DrawerTitle>{`Drawer ${swipeDirection}`}</DrawerTitle>
            </DrawerHeader>
          </DrawerContent>
        </Drawer>,
      )

      const popup = await screen.findByTestId(`drawer-${swipeDirection}`)
      expect(popup).toHaveAttribute('data-swipe-direction', swipeDirection)
      expect(popup).toHaveAttribute('data-swipe-axis', expectedAxis)
    },
  )

  test('sets data-snap-points on overlay and popup when snapPoints are provided', async () => {
    render(
      <Drawer open snapPoints={['31rem', 1]}>
        <DrawerContent data-testid="snap-drawer">
          <DrawerHeader>
            <DrawerTitle>Snap points</DrawerTitle>
          </DrawerHeader>
        </DrawerContent>
      </Drawer>,
    )

    const popup = await screen.findByTestId('snap-drawer')
    expect(popup).toHaveAttribute('data-snap-points', '')
    expect(popup).toHaveClass(
      'data-[swipe-direction=down]:data-snap-points:[--drawer-visible-inset:max(0px,calc(var(--drawer-snap-point-offset,0px)+min(0px,var(--drawer-swipe-movement-y,0px))))]',
      'data-[swipe-direction=up]:data-snap-points:[--drawer-visible-inset:max(0px,calc((var(--drawer-snap-point-offset,0px)+max(0px,var(--drawer-swipe-movement-y,0px)))*-1))]',
    )

    const surface = popup.querySelector('[data-slot="drawer-surface"]')
    expect(surface).not.toBeNull()
    expect(surface).toHaveClass(
      'mb-(--drawer-visible-inset,0px)',
      'rounded-[min(var(--radius-4xl),24px)]',
      'border',
      'bg-popover',
    )
    expect(surface).not.toHaveClass('mt-(--drawer-visible-inset,0px)')
    expect(popup).not.toHaveClass('bg-popover')

    const overlay = document.querySelector('[data-slot="drawer-overlay"]')
    expect(overlay).toHaveAttribute('data-snap-points', '')
  })

  test('applies top visible-inset margin on drawer-surface for upward snap drawers', async () => {
    render(
      <Drawer open swipeDirection="up" snapPoints={['31rem', 1]}>
        <DrawerContent data-testid="snap-drawer-up">
          <DrawerHeader>
            <DrawerTitle>Upward snap points</DrawerTitle>
          </DrawerHeader>
        </DrawerContent>
      </Drawer>,
    )

    const popup = await screen.findByTestId('snap-drawer-up')
    const surface = popup.querySelector('[data-slot="drawer-surface"]')
    expect(surface).not.toBeNull()
    expect(surface).toHaveClass('mt-(--drawer-visible-inset,0px)')
    expect(surface).not.toHaveClass('mb-(--drawer-visible-inset,0px)')
  })

  test('ignores snapPoints styling on horizontal drawers so Glass and surface selectors stay active on popup', async () => {
    render(
      <Drawer open swipeDirection="right" snapPoints={['22rem', 1]}>
        <DrawerContent data-testid="snap-drawer-right">
          <DrawerHeader>
            <DrawerTitle>Responsive side drawer</DrawerTitle>
          </DrawerHeader>
        </DrawerContent>
      </Drawer>,
    )

    const popup = await screen.findByTestId('snap-drawer-right')
    expect(popup).not.toHaveAttribute('data-snap-points')
    expect(popup).toHaveClass('bg-popover', 'border')
    expect(popup.querySelector('[data-slot="drawer-surface"]')).toBeNull()
    expect(
      document.querySelector('[data-slot="drawer-overlay"]'),
    ).not.toHaveAttribute('data-snap-points')
  })

  test('supports Base UI state callback className on DrawerContent, DrawerOverlay, DrawerTitle, and DrawerDescription', async () => {
    render(
      <Drawer open modal={false}>
        <DrawerOverlay
          data-testid="callback-overlay"
          className={(state) =>
            state.open ? 'overlay-open' : 'overlay-closed'
          }
        />
        <DrawerContent
          data-testid="callback-drawer"
          className={(state) => (state.open ? 'popup-open' : 'popup-closed')}
        >
          <DrawerHeader>
            <DrawerTitle className={() => 'title-cb'}>
              Callback Title
            </DrawerTitle>
            <DrawerDescription className={() => 'desc-cb'}>
              Callback description
            </DrawerDescription>
          </DrawerHeader>
        </DrawerContent>
      </Drawer>,
    )

    const popup = await screen.findByTestId('callback-drawer')
    expect(popup).toHaveClass('popup-open', 'bg-popover')
    expect(popup).not.toHaveClass('popup-closed')
    expect(screen.getByTestId('callback-overlay')).toHaveClass('overlay-open')
    expect(popup.querySelector('[data-slot="drawer-title"]')).toHaveClass(
      'title-cb',
      'font-heading',
    )
    expect(popup.querySelector('[data-slot="drawer-description"]')).toHaveClass(
      'desc-cb',
      'text-muted-foreground',
    )
  })

  test.each([false, 'trap-focus'] as const)(
    'omits backdrop overlay when modal=%s',
    async (modal) => {
      render(
        <Drawer open modal={modal}>
          <DrawerContent data-testid={`drawer-modal-${String(modal)}`}>
            <DrawerHeader>
              <DrawerTitle>Non-blocking drawer</DrawerTitle>
            </DrawerHeader>
          </DrawerContent>
        </Drawer>,
      )

      await screen.findByTestId(`drawer-modal-${String(modal)}`)
      expect(document.querySelector('[data-slot="drawer-overlay"]')).toBeNull()

      const viewport = document.querySelector('[data-slot="drawer-viewport"]')
      expect(viewport).toHaveAttribute('data-modal', String(modal))
    },
  )

  test('supports nested drawers', async () => {
    const user = userEvent.setup()

    render(
      <Drawer swipeDirection="right">
        <DrawerTrigger render={<Button type="button" />}>
          Open Parent
        </DrawerTrigger>
        <DrawerContent data-testid="parent-drawer">
          <DrawerHeader>
            <DrawerTitle>Parent Drawer</DrawerTitle>
          </DrawerHeader>
          <DrawerFooter>
            <Drawer swipeDirection="right">
              <DrawerTrigger render={<Button type="button" />}>
                Open Nested
              </DrawerTrigger>
              <DrawerContent data-testid="nested-drawer">
                <DrawerHeader>
                  <DrawerTitle>Nested Drawer</DrawerTitle>
                </DrawerHeader>
                <DrawerFooter>
                  <DrawerClose render={<Button type="button" />}>
                    Close Nested
                  </DrawerClose>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>,
    )

    await user.click(screen.getByRole('button', { name: 'Open Parent' }))
    expect(await screen.findByTestId('parent-drawer')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Open Nested' }))
    expect(await screen.findByTestId('nested-drawer')).toBeVisible()
    expect(screen.getByTestId('parent-drawer')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Close Nested' }))
    await waitFor(() => {
      expect(screen.queryByTestId('nested-drawer')).not.toBeInTheDocument()
    })
    expect(screen.getByTestId('parent-drawer')).toBeVisible()
  })

  test('throws when DrawerContent is rendered outside Drawer', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(() =>
        render(
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Orphan</DrawerTitle>
            </DrawerHeader>
          </DrawerContent>,
        ),
      ).toThrow('useDrawer must be used within a Drawer.')
    } finally {
      errorSpy.mockRestore()
    }
  })
})
