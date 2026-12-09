import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'

import { Button } from './button'
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './dialog'

describe('Dialog primitive', () => {
  test('renders pinned DialogHeader and DialogFooter around a scrollable DialogBody and omits close button by default', async () => {
    const user = userEvent.setup()

    render(
      <Dialog>
        <DialogTrigger render={<Button type="button" />}>
          Open Dialog
        </DialogTrigger>
        <DialogContent data-testid="dialog-content">
          <DialogHeader>
            <DialogTitle>Checklist</DialogTitle>
            <DialogDescription>Review deployment gates.</DialogDescription>
          </DialogHeader>
          <DialogBody data-testid="dialog-body">
            <p>Scrollable content</p>
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <Button type="button">Confirm</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    )

    await user.click(screen.getByRole('button', { name: 'Open Dialog' }))

    const content = await screen.findByTestId('dialog-content')
    expect(content).toBeVisible()
    expect(content).not.toHaveAttribute('data-show-close')
    expect(content).toHaveClass(
      'group/dialog-content',
      'flex',
      'max-h-[min(85svh,40rem)]',
      'flex-col',
      'overflow-hidden',
      'overscroll-contain',
    )

    const directSlots = Array.from(content.children).map((child) =>
      child.getAttribute('data-slot'),
    )
    expect(directSlots).toEqual([
      'dialog-header',
      'dialog-body',
      'dialog-footer',
    ])
    expect(
      content.querySelector(':scope > [data-slot="dialog-close"]'),
    ).toBeNull()

    const header = content.querySelector('[data-slot="dialog-header"]')
    const body = screen.getByTestId('dialog-body')
    const footer = content.querySelector('[data-slot="dialog-footer"]')

    expect(header).toHaveClass(
      'shrink-0',
      'border-b',
      'px-6',
      'py-4',
      'group-data-[show-close]/dialog-content:pe-12',
    )
    expect(body).toHaveClass(
      'min-h-0',
      'min-w-0',
      'flex-auto',
      'overflow-y-auto',
      'overscroll-contain',
      'px-6',
      'py-4',
    )
    expect(footer).toHaveClass(
      'mt-auto',
      'shrink-0',
      'border-t',
      'px-6',
      'py-4',
      'sm:flex-row',
      'sm:justify-end',
    )

    const overlay = document.querySelector('[data-slot="dialog-overlay"]')
    expect(overlay).toHaveClass('overflow-hidden', 'overscroll-contain')
  })

  test('renders children directly without inserting extra wrapper elements', async () => {
    render(
      <Dialog open>
        <DialogContent data-testid="direct-dialog">
          <DialogTitle className="sr-only">Command Palette</DialogTitle>
          <DialogDescription className="sr-only">
            Search available commands
          </DialogDescription>
          <div data-testid="custom-container" className="flex flex-col">
            Custom layout content
          </div>
        </DialogContent>
      </Dialog>,
    )

    const content = await screen.findByTestId('direct-dialog')
    expect(content.querySelector('[data-slot="dialog-body"]')).toBeNull()
    expect(screen.getByTestId('custom-container').parentElement).toBe(content)
  })

  test('supports form-wrapped DialogHeader, DialogBody, and DialogFooter and merges custom classNames', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn((event: React.FormEvent) => {
      event.preventDefault()
    })

    render(
      <Dialog open>
        <DialogContent data-testid="form-dialog">
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
            <DialogHeader className="border-b-0">
              <DialogTitle>Edit Record</DialogTitle>
            </DialogHeader>
            <DialogBody className="p-0" data-testid="form-body">
              <div>Form fields</div>
            </DialogBody>
            <DialogFooter className="border-t-0 justify-between">
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>,
    )

    const content = await screen.findByTestId('form-dialog')
    const header = content.querySelector('[data-slot="dialog-header"]')
    const body = screen.getByTestId('form-body')
    const footer = content.querySelector('[data-slot="dialog-footer"]')

    expect(header).toHaveClass('border-b-0')
    expect(body).toHaveClass('p-0')
    expect(body).not.toHaveClass('px-6')
    expect(body).not.toHaveClass('py-4')
    expect(footer).toHaveClass('border-t-0', 'justify-between')

    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  test('renders optional close button with custom closeLabel, closes on click, and restores focus to trigger', async () => {
    const user = userEvent.setup()

    render(
      <Dialog>
        <DialogTrigger render={<Button type="button" />}>
          Open Modal
        </DialogTrigger>
        <DialogContent
          showCloseButton
          closeLabel="Dismiss modal"
          data-testid="closable-dialog"
        >
          <DialogHeader>
            <DialogTitle>Closable</DialogTitle>
          </DialogHeader>
          <DialogBody>Body</DialogBody>
        </DialogContent>
      </Dialog>,
    )

    const trigger = screen.getByRole('button', { name: 'Open Modal' })
    await user.click(trigger)

    const content = await screen.findByTestId('closable-dialog')
    expect(content).toBeVisible()
    expect(content).toHaveAttribute('data-show-close', '')

    const closeButton = content.querySelector(
      ':scope > [data-slot="dialog-close"]',
    )
    expect(closeButton).toHaveClass('top-3', 'end-3', 'z-10')

    await user.click(screen.getByRole('button', { name: 'Dismiss modal' }))
    await waitFor(() => {
      expect(screen.queryByTestId('closable-dialog')).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(trigger).toHaveFocus()
    })
  })

  test('defaults built-in close button label to "Close" when showCloseButton is true', async () => {
    const user = userEvent.setup()

    render(
      <Dialog>
        <DialogTrigger render={<Button type="button" />}>
          Launch Dialog
        </DialogTrigger>
        <DialogContent showCloseButton data-testid="default-label-dialog">
          <DialogHeader>
            <DialogTitle>Default Close Label</DialogTitle>
          </DialogHeader>
          <DialogBody>Body</DialogBody>
        </DialogContent>
      </Dialog>,
    )

    await user.click(screen.getByRole('button', { name: 'Launch Dialog' }))
    expect(await screen.findByTestId('default-label-dialog')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => {
      expect(
        screen.queryByTestId('default-label-dialog'),
      ).not.toBeInTheDocument()
    })
  })
})
