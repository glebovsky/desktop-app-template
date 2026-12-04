import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'

import {
  AttachmentDropzone,
  AttachmentItem,
  AttachmentList,
  formatAttachmentSize,
} from './attachment'

function createDataTransfer(files: File[]) {
  return {
    files,
    dropEffect: 'none',
  }
}

describe('Attachment primitives', () => {
  test('formatAttachmentSize formats bytes, KB, MB, GB, and non-positive values', () => {
    expect(formatAttachmentSize(0)).toBe('0 B')
    expect(formatAttachmentSize(-5)).toBe('0 B')
    expect(formatAttachmentSize(Number.NaN)).toBe('0 B')
    expect(formatAttachmentSize(512)).toBe('512 B')
    expect(formatAttachmentSize(1024)).toBe('1 KB')
    expect(formatAttachmentSize(1536)).toBe('1.5 KB')
    expect(formatAttachmentSize(2 * 1024 * 1024)).toBe('2 MB')
    expect(formatAttachmentSize(1.25 * 1024 * 1024 * 1024)).toBe('1.3 GB')
  })

  test('AttachmentDropzone selects files via file input and wires aria-describedby', async () => {
    const user = userEvent.setup()
    const onFilesSelected = vi.fn()

    const { container } = render(
      <AttachmentDropzone
        accept=".pdf,.txt"
        description="PDF or plain text up to 10 MB"
        onFilesSelected={onFilesSelected}
      />,
    )

    const dropzoneButton = screen.getByRole('button', {
      name: /Drop files here or click to browse/i,
    })
    expect(dropzoneButton).toHaveAccessibleDescription(
      'PDF or plain text up to 10 MB',
    )

    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement
    expect(input).not.toBeNull()
    expect(input).toHaveAttribute('accept', '.pdf,.txt')
    expect(input).toHaveAttribute('multiple')

    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    await user.upload(input, file)

    expect(onFilesSelected).toHaveBeenCalledTimes(1)
    expect(onFilesSelected).toHaveBeenCalledWith([file])
  })

  test('AttachmentDropzone tracks drag-over state and handles file drop', () => {
    const onFilesSelected = vi.fn()

    render(<AttachmentDropzone onFilesSelected={onFilesSelected} />)

    const dropzone = screen.getByRole('button', {
      name: /Drop files here or click to browse/i,
    })

    expect(dropzone).not.toHaveAttribute('data-dragging')

    // Nested dragEnter / dragLeave should keep dragging active until depth returns to 0
    fireEvent.dragEnter(dropzone, { dataTransfer: createDataTransfer([]) })
    expect(dropzone).toHaveAttribute('data-dragging', 'true')

    fireEvent.dragEnter(dropzone, { dataTransfer: createDataTransfer([]) })
    fireEvent.dragLeave(dropzone, { dataTransfer: createDataTransfer([]) })
    expect(dropzone).toHaveAttribute('data-dragging', 'true')

    fireEvent.dragLeave(dropzone, { dataTransfer: createDataTransfer([]) })
    expect(dropzone).not.toHaveAttribute('data-dragging')

    // Drop emits files and resets dragging state
    const fileA = new File(['a'], 'report.pdf', { type: 'application/pdf' })
    const fileB = new File(['b'], 'chart.png', { type: 'image/png' })
    fireEvent.dragEnter(dropzone, {
      dataTransfer: createDataTransfer([fileA, fileB]),
    })
    fireEvent.dragOver(dropzone, {
      dataTransfer: createDataTransfer([fileA, fileB]),
    })
    fireEvent.drop(dropzone, {
      dataTransfer: createDataTransfer([fileA, fileB]),
    })

    expect(dropzone).not.toHaveAttribute('data-dragging')
    expect(onFilesSelected).toHaveBeenCalledTimes(1)
    expect(onFilesSelected).toHaveBeenCalledWith([fileA, fileB])
  })

  test('AttachmentDropzone respects multiple={false} and disabled', () => {
    const onSingle = vi.fn()
    const onDisabled = vi.fn()

    render(
      <>
        <AttachmentDropzone
          label="Single file"
          multiple={false}
          onFilesSelected={onSingle}
        />
        <AttachmentDropzone
          label="Disabled dropzone"
          disabled
          onFilesSelected={onDisabled}
        />
      </>,
    )

    const fileA = new File(['a'], 'first.csv', { type: 'text/csv' })
    const fileB = new File(['b'], 'second.csv', { type: 'text/csv' })

    const singleDropzone = screen.getByRole('button', { name: /Single file/i })
    fireEvent.drop(singleDropzone, {
      dataTransfer: createDataTransfer([fileA, fileB]),
    })
    expect(onSingle).toHaveBeenCalledWith([fileA])

    const disabledDropzone = screen.getByRole('button', {
      name: /Disabled dropzone/i,
    })
    expect(disabledDropzone).toBeDisabled()
    expect(disabledDropzone).toHaveAttribute('data-disabled', 'true')

    fireEvent.dragEnter(disabledDropzone, {
      dataTransfer: createDataTransfer([fileA]),
    })
    expect(disabledDropzone).not.toHaveAttribute('data-dragging')

    fireEvent.drop(disabledDropzone, {
      dataTransfer: createDataTransfer([fileA]),
    })
    expect(onDisabled).not.toHaveBeenCalled()
  })

  test('AttachmentList and AttachmentItem display metadata, status/error, and accessible remove action', async () => {
    const user = userEvent.setup()
    const onRemovePdf = vi.fn()

    render(
      <AttachmentList aria-label="Uploaded files">
        <AttachmentItem
          name="invoice.pdf"
          size={2048}
          mimeType="application/pdf"
          statusText="Ready"
          onRemove={onRemovePdf}
        />
        <AttachmentItem
          name="screenshot.png"
          size={1_572_864}
          status="uploading"
          statusText="Uploading…"
        />
        <AttachmentItem
          name="archive.zip"
          size={512}
          error="File exceeds 10 MB limit"
          onRemove={vi.fn()}
          removeLabel="Dismiss archive.zip"
        />
      </AttachmentList>,
    )

    const list = screen.getByRole('list', { name: 'Uploaded files' })
    expect(list).toHaveAttribute('data-slot', 'attachment-list')

    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(3)

    expect(screen.getByText('invoice.pdf')).toBeVisible()
    expect(screen.getByText('2 KB')).toBeVisible()
    expect(screen.getByText('Ready')).toBeVisible()
    expect(items[0]).toHaveAttribute('data-status', 'default')

    expect(screen.getByText('screenshot.png')).toBeVisible()
    expect(screen.getByText('1.5 MB')).toBeVisible()
    expect(screen.getByText('Uploading…')).toBeVisible()
    expect(items[1]).toHaveAttribute('data-status', 'uploading')

    expect(screen.getByText('archive.zip')).toBeVisible()
    expect(screen.getByText('512 B')).toBeVisible()
    expect(screen.getByText('File exceeds 10 MB limit')).toBeVisible()
    expect(items[2]).toHaveAttribute('data-status', 'error')

    // Only items with onRemove render a remove button
    expect(
      screen.queryByRole('button', { name: 'Remove screenshot.png' }),
    ).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Dismiss archive.zip' }),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Remove invoice.pdf' }))
    expect(onRemovePdf).toHaveBeenCalledTimes(1)
  })
})
