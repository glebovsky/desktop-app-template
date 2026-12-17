import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'

import { Button } from './button'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './sheet'

describe('Sheet primitive', () => {
  test('renders pinned SheetHeader and SheetFooter around a scrollable SheetBody', async () => {
    const user = userEvent.setup()

    render(
      <Sheet>
        <SheetTrigger render={<Button type="button" />}>
          Open Sheet
        </SheetTrigger>
        <SheetContent data-testid="sheet-content">
          <SheetHeader>
            <SheetTitle>Inspector</SheetTitle>
            <SheetDescription>Inspect current document.</SheetDescription>
          </SheetHeader>
          <SheetBody data-testid="sheet-body">
            <p>Scrollable content</p>
          </SheetBody>
          <SheetFooter>
            <Button type="button">Apply</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>,
    )

    await user.click(screen.getByRole('button', { name: 'Open Sheet' }))

    const content = await screen.findByTestId('sheet-content')
    expect(content).toBeVisible()
    expect(content).toHaveAttribute('data-side', 'right')
    expect(content).toHaveAttribute('data-show-close', '')
    expect(content).toHaveClass(
      'flex',
      'flex-col',
      'overflow-hidden',
      'overscroll-contain',
      'transition-[transform,translate,opacity]',
    )
    expect(content).not.toHaveClass('transition')

    const directSlots = Array.from(content.children).map((child) =>
      child.getAttribute('data-slot'),
    )
    expect(directSlots).toEqual([
      'sheet-header',
      'sheet-body',
      'sheet-footer',
      'sheet-close',
    ])

    const header = content.querySelector('[data-slot="sheet-header"]')
    const body = screen.getByTestId('sheet-body')
    const footer = content.querySelector('[data-slot="sheet-footer"]')
    const closeButton = content.querySelector(
      ':scope > [data-slot="sheet-close"]',
    )

    expect(header).toHaveClass(
      'shrink-0',
      'border-b',
      'group-data-[show-close]/sheet-content:pe-12',
    )
    expect(body).toHaveClass(
      'min-h-0',
      'min-w-0',
      'flex-auto',
      'overflow-y-auto',
      'overscroll-contain',
      'p-4',
    )
    expect(footer).toHaveClass('mt-auto', 'shrink-0', 'border-t')
    expect(closeButton).toHaveClass('top-3', 'end-3', 'z-10')

    const overlay = document.querySelector('[data-slot="sheet-overlay"]')
    expect(overlay).toHaveClass('overflow-hidden', 'overscroll-contain')
  })

  test('renders children directly without inserting extra wrapper elements', async () => {
    render(
      <Sheet open>
        <SheetContent data-testid="direct-sheet">
          <SheetHeader className="sr-only">
            <SheetTitle>Sidebar</SheetTitle>
            <SheetDescription>Mobile sidebar</SheetDescription>
          </SheetHeader>
          <div data-testid="custom-container" className="flex h-full flex-col">
            Sidebar content
          </div>
        </SheetContent>
      </Sheet>,
    )

    const content = await screen.findByTestId('direct-sheet')
    expect(content.querySelector('[data-slot="sheet-body"]')).toBeNull()
    expect(screen.getByTestId('custom-container').parentElement).toBe(content)
  })

  test('supports form-wrapped SheetHeader, SheetBody, and SheetFooter and merges custom classNames', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn((event: React.FormEvent) => {
      event.preventDefault()
    })

    render(
      <Sheet open>
        <SheetContent data-testid="form-sheet">
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
            <SheetHeader className="border-b-0">
              <SheetTitle>Edit Record</SheetTitle>
            </SheetHeader>
            <SheetBody className="p-0" data-testid="form-body">
              <div>Form fields</div>
            </SheetBody>
            <SheetFooter className="border-t-0 sm:flex-row sm:justify-end">
              <Button type="submit">Save Changes</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>,
    )

    const content = await screen.findByTestId('form-sheet')
    const header = content.querySelector('[data-slot="sheet-header"]')
    const body = screen.getByTestId('form-body')
    const footer = content.querySelector('[data-slot="sheet-footer"]')

    expect(header).toHaveClass('border-b-0')
    expect(body).toHaveClass('p-0')
    expect(body).not.toHaveClass('p-4')
    expect(footer).toHaveClass('border-t-0', 'sm:flex-row', 'sm:justify-end')

    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  test('closes via close button and restores focus to trigger', async () => {
    const user = userEvent.setup()

    render(
      <Sheet>
        <SheetTrigger render={<Button type="button" />}>
          Open Drawer
        </SheetTrigger>
        <SheetContent data-testid="closable-sheet">
          <SheetHeader>
            <SheetTitle>Closable</SheetTitle>
          </SheetHeader>
          <SheetBody>Body</SheetBody>
        </SheetContent>
      </Sheet>,
    )

    const trigger = screen.getByRole('button', { name: 'Open Drawer' })
    await user.click(trigger)
    expect(await screen.findByTestId('closable-sheet')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => {
      expect(screen.queryByTestId('closable-sheet')).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(trigger).toHaveFocus()
    })
  })

  test('omits close button and data-show-close when showCloseButton={false}', async () => {
    render(
      <Sheet open>
        <SheetContent showCloseButton={false} data-testid="no-close-sheet">
          <SheetHeader>
            <SheetTitle>No Close Button</SheetTitle>
          </SheetHeader>
          <SheetBody>Body</SheetBody>
        </SheetContent>
      </Sheet>,
    )

    const noClose = await screen.findByTestId('no-close-sheet')
    expect(noClose).not.toHaveAttribute('data-show-close')
    expect(noClose.querySelector('[data-slot="sheet-close"]')).toBeNull()
  })

  test.each(['right', 'left', 'top', 'bottom'] as const)(
    'applies side-specific layout bounds for side="%s"',
    async (side) => {
      render(
        <Sheet open>
          <SheetContent side={side} data-testid={`sheet-${side}`}>
            <SheetHeader>
              <SheetTitle>{`Sheet ${side}`}</SheetTitle>
            </SheetHeader>
            <SheetBody>Content</SheetBody>
            <SheetFooter>
              <Button type="button">Done</Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>,
      )

      const content = await screen.findByTestId(`sheet-${side}`)
      expect(content).toHaveAttribute('data-side', side)

      if (side === 'left' || side === 'right') {
        expect(content.className).toContain(`data-[side=${side}]:h-full`)
        expect(content).toHaveClass('w-full', 'sm:max-w-sm')
        expect(content.className).not.toContain(`data-[side=${side}]:w-`)
        expect(content.className).not.toContain(`data-[side=${side}]:sm:max-w-`)
      } else {
        expect(content.className).toContain(`data-[side=${side}]:h-auto`)
        expect(content.className).toContain(`data-[side=${side}]:max-h-[85svh]`)
        expect(content).not.toHaveClass('w-full')
        expect(content).not.toHaveClass('sm:max-w-sm')
      }
    },
  )

  test.each(['right', 'left'] as const)(
    'allows consumer width and max-width classes to override side="%s" defaults without specificity conflicts',
    async (side) => {
      const { rerender } = render(
        <Sheet open>
          <SheetContent
            side={side}
            className="w-full sm:max-w-lg"
            data-testid={`custom-width-${side}`}
          >
            <SheetHeader>
              <SheetTitle>Details</SheetTitle>
            </SheetHeader>
            <SheetBody>Body</SheetBody>
          </SheetContent>
        </Sheet>,
      )

      const wideSheet = await screen.findByTestId(`custom-width-${side}`)
      expect(wideSheet).toHaveClass('w-full', 'sm:max-w-lg')
      expect(wideSheet).not.toHaveClass('sm:max-w-sm')
      expect(wideSheet.className).not.toContain(`data-[side=${side}]:w-`)
      expect(wideSheet.className).not.toContain(`data-[side=${side}]:sm:max-w-`)

      rerender(
        <Sheet open>
          <SheetContent
            side={side}
            className="w-(--sidebar-width)"
            data-testid={`custom-width-${side}`}
          >
            <SheetHeader>
              <SheetTitle>Sidebar</SheetTitle>
            </SheetHeader>
            <SheetBody>Body</SheetBody>
          </SheetContent>
        </Sheet>,
      )

      const sidebarSheet = await screen.findByTestId(`custom-width-${side}`)
      expect(sidebarSheet).toHaveClass('w-(--sidebar-width)', 'sm:max-w-sm')
      expect(sidebarSheet).not.toHaveClass('w-full')
      expect(sidebarSheet).not.toHaveClass('sm:w-3/4')

      rerender(
        <Sheet open>
          <SheetContent
            side={side}
            className="w-3/4 sm:max-w-md"
            data-testid={`custom-width-${side}`}
          >
            <SheetHeader>
              <SheetTitle>Narrow</SheetTitle>
            </SheetHeader>
            <SheetBody>Body</SheetBody>
          </SheetContent>
        </Sheet>,
      )

      const narrowSheet = await screen.findByTestId(`custom-width-${side}`)
      expect(narrowSheet).toHaveClass('w-3/4', 'sm:max-w-md')
      expect(narrowSheet).not.toHaveClass('w-full')
      expect(narrowSheet).not.toHaveClass('sm:max-w-sm')
    },
  )
})
