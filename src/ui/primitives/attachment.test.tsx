import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FileTextIcon, XIcon } from 'lucide-react'
import { describe, expect, test, vi } from 'vitest'

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from './attachment'

describe('Attachment primitive', () => {
  test('renders Attachment states, sizes, orientations, and media variants', () => {
    const { container } = render(
      <AttachmentGroup>
        <Attachment state="done" size="default" orientation="horizontal">
          <AttachmentMedia variant="icon">
            <FileTextIcon aria-hidden="true" />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>report.pdf</AttachmentTitle>
            <AttachmentDescription>1.2 MB</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
        <Attachment state="uploading" size="sm" orientation="vertical">
          <AttachmentMedia variant="image">
            <img alt="Preview" src="/preview.png" />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>diagram.png</AttachmentTitle>
            <AttachmentDescription>Uploading…</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
        <Attachment state="error" size="xs">
          <AttachmentContent>
            <AttachmentTitle>corrupt.zip</AttachmentTitle>
            <AttachmentDescription>Checksum mismatch</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
        <Attachment state="idle">
          <AttachmentContent>
            <AttachmentTitle>Add file</AttachmentTitle>
          </AttachmentContent>
        </Attachment>
      </AttachmentGroup>,
    )

    const group = container.querySelector('[data-slot="attachment-group"]')
    expect(group).not.toBeNull()

    const attachments = container.querySelectorAll('[data-slot="attachment"]')
    expect(attachments).toHaveLength(4)

    expect(attachments[0]).toHaveAttribute('data-state', 'done')
    expect(attachments[0]).toHaveAttribute('data-size', 'default')
    expect(attachments[0]).toHaveAttribute('data-orientation', 'horizontal')

    expect(attachments[1]).toHaveAttribute('data-state', 'uploading')
    expect(attachments[1]).toHaveAttribute('data-size', 'sm')
    expect(attachments[1]).toHaveAttribute('data-orientation', 'vertical')

    expect(attachments[2]).toHaveAttribute('data-state', 'error')
    expect(attachments[2]).toHaveAttribute('data-size', 'xs')

    expect(attachments[3]).toHaveAttribute('data-state', 'idle')

    const mediaItems = container.querySelectorAll(
      '[data-slot="attachment-media"]',
    )
    expect(mediaItems[0]).toHaveAttribute('data-variant', 'icon')
    expect(mediaItems[1]).toHaveAttribute('data-variant', 'image')

    expect(screen.getByText('report.pdf')).toBeVisible()
    expect(screen.getByText('1.2 MB')).toBeVisible()
    expect(screen.getByText('Checksum mismatch')).toBeVisible()
  })

  test('AttachmentTrigger and AttachmentAction handle clicks and custom render targets', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    const onRemove = vi.fn()

    render(
      <AttachmentGroup>
        <Attachment>
          <AttachmentTrigger aria-label="Open report.pdf" onClick={onOpen} />
          <AttachmentMedia>
            <FileTextIcon aria-hidden="true" />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>report.pdf</AttachmentTitle>
            <AttachmentDescription>PDF · 240 KB</AttachmentDescription>
          </AttachmentContent>
          <AttachmentActions>
            <AttachmentAction aria-label="Remove report.pdf" onClick={onRemove}>
              <XIcon aria-hidden="true" />
            </AttachmentAction>
          </AttachmentActions>
        </Attachment>
        <Attachment>
          <AttachmentTrigger
            aria-label="Download spec.md"
            render={<a href="#spec" />}
          />
          <AttachmentContent>
            <AttachmentTitle>spec.md</AttachmentTitle>
          </AttachmentContent>
        </Attachment>
      </AttachmentGroup>,
    )

    const openTrigger = screen.getByRole('button', { name: 'Open report.pdf' })
    expect(openTrigger).toHaveAttribute('type', 'button')
    expect(openTrigger).toHaveAttribute('data-slot', 'attachment-trigger')

    await user.click(openTrigger)
    expect(onOpen).toHaveBeenCalledTimes(1)

    const removeButton = screen.getByRole('button', {
      name: 'Remove report.pdf',
    })
    expect(removeButton).toHaveAttribute('data-slot', 'attachment-action')

    await user.click(removeButton)
    expect(onRemove).toHaveBeenCalledTimes(1)

    const linkTrigger = screen.getByRole('link', { name: 'Download spec.md' })
    expect(linkTrigger).toHaveAttribute('href', '#spec')
    expect(linkTrigger).toHaveAttribute('data-slot', 'attachment-trigger')
  })
})
