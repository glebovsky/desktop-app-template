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

function CustomSheetContents() {
  return (
    <>
      <SheetHeader>
        <SheetTitle>Custom Component</SheetTitle>
      </SheetHeader>
      <SheetBody data-testid="custom-body">
        <div>Nested content</div>
      </SheetBody>
      <SheetFooter>
        <Button type="button">Done</Button>
      </SheetFooter>
    </>
  )
}

describe('Sheet primitive', () => {
  test('pins SheetHeader and SheetFooter around a scrollable SheetBody without double-wrapping', async () => {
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
          <SheetBody data-testid="explicit-body">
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
    )

    const header = content.querySelector('[data-slot="sheet-header"]')
    const bodies = content.querySelectorAll('[data-slot="sheet-body"]')
    const footer = content.querySelector('[data-slot="sheet-footer"]')
    const closeButton = content.querySelector(
      ':scope > [data-slot="sheet-close"]',
    )

    expect(header).not.toBeNull()
    expect(bodies).toHaveLength(1)
    expect(footer).not.toBeNull()
    expect(closeButton).not.toBeNull()

    expect(header).toHaveClass(
      'shrink-0',
      'border-b',
      'group-data-[show-close]/sheet-content:pe-12',
    )
    expect(bodies[0]).toBe(screen.getByTestId('explicit-body'))
    expect(bodies[0]).toHaveClass(
      'min-h-0',
      'min-w-0',
      'flex-auto',
      'overflow-y-auto',
      'overscroll-contain',
      'p-4',
    )
    expect(footer).toHaveClass('mt-auto', 'shrink-0', 'border-t')
    expect(closeButton).toHaveClass('z-10')

    const overlay = document.querySelector('[data-slot="sheet-overlay"]')
    expect(overlay).toHaveClass('overflow-hidden', 'overscroll-contain')
  })

  test('automatically wraps direct middle siblings into a single scrollable body when SheetBody is omitted', async () => {
    render(
      <Sheet open>
        <SheetContent data-testid="direct-sheet">
          <SheetHeader>
            <SheetTitle>Direct Children</SheetTitle>
            <SheetDescription>No explicit SheetBody wrapper.</SheetDescription>
          </SheetHeader>
          <p>First middle sibling</p>
          <div className="px-4">Second middle sibling</div>
          <SheetFooter>
            <Button type="button">Save</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>,
    )

    const content = await screen.findByTestId('direct-sheet')
    const directSlots = Array.from(content.children).map((child) =>
      child.getAttribute('data-slot'),
    )
    expect(directSlots).toEqual([
      'sheet-header',
      'sheet-body',
      'sheet-footer',
      'sheet-close',
    ])

    const implicitBody = content.querySelector('[data-slot="sheet-body"]')
    expect(implicitBody).not.toBeNull()
    expect(implicitBody).toHaveClass(
      'min-h-0',
      'min-w-0',
      'flex-auto',
      'overflow-y-auto',
      'overscroll-contain',
    )
    expect(implicitBody).not.toHaveClass('p-4')
    expect(implicitBody).toContainElement(
      screen.getByText('First middle sibling'),
    )
    expect(implicitBody).toContainElement(
      screen.getByText('Second middle sibling'),
    )
  })

  test('flattens Fragment children so conditional header, content, and footer stay pinned cleanly', async () => {
    const entry = { title: 'Audit Event' }

    render(
      <Sheet open>
        <SheetContent data-testid="fragment-sheet">
          {entry ? (
            <>
              <SheetHeader>
                <SheetTitle>{entry.title}</SheetTitle>
              </SheetHeader>
              <div>Event payload</div>
              <SheetFooter>
                <Button type="button">Close</Button>
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>,
    )

    const content = await screen.findByTestId('fragment-sheet')
    const directSlots = Array.from(content.children).map((child) =>
      child.getAttribute('data-slot'),
    )
    expect(directSlots).toEqual([
      'sheet-header',
      'sheet-body',
      'sheet-footer',
      'sheet-close',
    ])
    expect(content.querySelector('[data-slot="sheet-body"]')).toContainElement(
      screen.getByText('Event payload'),
    )
  })

  test('supports form-wrapped sheets both with and without SheetBody and submits cleanly', async () => {
    const user = userEvent.setup()
    const onSubmitWithoutBody = vi.fn((event: React.FormEvent) => {
      event.preventDefault()
    })

    const { rerender } = render(
      <Sheet open>
        <SheetContent data-testid="form-sheet">
          <form onSubmit={onSubmitWithoutBody}>
            <SheetHeader>
              <SheetTitle>Edit Record</SheetTitle>
            </SheetHeader>
            <div>Form fields</div>
            <SheetFooter>
              <Button type="submit">Save Changes</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>,
    )

    const content = await screen.findByTestId('form-sheet')
    const form = content.querySelector(':scope > form')
    expect(form).not.toBeNull()
    expect(
      Array.from(form?.children ?? []).map((child) =>
        child.getAttribute('data-slot'),
      ),
    ).toEqual(['sheet-header', 'sheet-body', 'sheet-footer'])

    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    expect(onSubmitWithoutBody).toHaveBeenCalledTimes(1)

    const onSubmitWithBody = vi.fn((event: React.FormEvent) => {
      event.preventDefault()
    })
    rerender(
      <Sheet open>
        <SheetContent data-testid="form-sheet">
          <form onSubmit={onSubmitWithBody}>
            <SheetHeader>
              <SheetTitle>Edit Record</SheetTitle>
            </SheetHeader>
            <SheetBody data-testid="form-explicit-body">
              <div>Explicit body fields</div>
            </SheetBody>
            <SheetFooter>
              <Button type="submit">Save Changes</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>,
    )

    expect(content.querySelectorAll('[data-slot="sheet-body"]')).toHaveLength(1)
    expect(content.querySelector('[data-slot="sheet-body"]')).toBe(
      screen.getByTestId('form-explicit-body'),
    )
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    expect(onSubmitWithBody).toHaveBeenCalledTimes(1)
  })

  test('does not double-wrap a custom child component that renders its own SheetHeader, SheetBody, and SheetFooter', async () => {
    render(
      <Sheet open>
        <SheetContent data-testid="custom-sheet">
          <CustomSheetContents />
        </SheetContent>
      </Sheet>,
    )

    const content = await screen.findByTestId('custom-sheet')
    const bodies = content.querySelectorAll('[data-slot="sheet-body"]')
    expect(bodies).toHaveLength(1)
    expect(bodies[0]).toBe(screen.getByTestId('custom-body'))
  })

  test('handles header-only, footer-only, and header-plus-footer-only layouts cleanly', async () => {
    const { rerender } = render(
      <Sheet open>
        <SheetContent data-testid="partial-sheet">
          <SheetHeader>
            <SheetTitle>Header Only</SheetTitle>
          </SheetHeader>
          <div>Body without footer</div>
        </SheetContent>
      </Sheet>,
    )

    const content = await screen.findByTestId('partial-sheet')
    expect(
      Array.from(content.children).map((el) => el.getAttribute('data-slot')),
    ).toEqual(['sheet-header', 'sheet-body', 'sheet-close'])

    rerender(
      <Sheet open>
        <SheetContent data-testid="partial-sheet">
          <div>Body without header</div>
          <SheetFooter>
            <Button type="button">Confirm</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>,
    )
    expect(
      Array.from(content.children).map((el) => el.getAttribute('data-slot')),
    ).toEqual(['sheet-body', 'sheet-footer', 'sheet-close'])

    rerender(
      <Sheet open>
        <SheetContent data-testid="partial-sheet">
          <SheetHeader>
            <SheetTitle>Empty Middle</SheetTitle>
          </SheetHeader>
          <SheetFooter>
            <Button type="button">Confirm</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>,
    )
    expect(
      Array.from(content.children).map((el) => el.getAttribute('data-slot')),
    ).toEqual(['sheet-header', 'sheet-footer', 'sheet-close'])
  })

  test('closes via close button, restores focus to trigger, and respects showCloseButton={false}', async () => {
    const user = userEvent.setup()

    const { rerender } = render(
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

    rerender(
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
      } else {
        expect(content.className).toContain(`data-[side=${side}]:h-auto`)
        expect(content.className).toContain(`data-[side=${side}]:max-h-[85svh]`)
      }
    },
  )
})
