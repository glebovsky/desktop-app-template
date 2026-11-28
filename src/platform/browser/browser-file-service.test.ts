import { describe, expect, test, vi } from 'vitest'

import type { BrowserFileHandle } from './browser-file-api'
import { createBrowserFileService } from './browser-file-service'

describe('createBrowserFileService', () => {
  test('opens a file, detects conflict on save, and saves when clean', async () => {
    let diskBytes = new Uint8Array([1, 2, 3])
    const written: Uint8Array[] = []

    const handle: BrowserFileHandle = {
      getFile: async () => ({
        name: 'data.bin',
        arrayBuffer: async () => diskBytes.slice().buffer,
      }),
      createWritable: async () => ({
        write: async (bytes) => {
          written.push(bytes)
        },
        close: async () => {
          const last = written.at(-1)
          if (last) diskBytes = last.slice()
        },
        abort: async () => {},
      }),
      isSameEntry: async (other) => other === handle,
    }

    const service = createBrowserFileService({
      openPicker: async () => handle,
      savePicker: async () => handle,
      openInput: async () => null,
      download: vi.fn(),
      digest: async (bytes) => Array.from(bytes).join(','),
    })

    const opened = await service.openFile()
    expect(opened.status).toBe('opened')
    if (opened.status !== 'opened') return

    // Simulate external disk mutation -> conflict
    diskBytes = new Uint8Array([9, 9, 9])
    const conflict = await service.saveFile({
      mode: 'save',
      reference: opened.file.reference,
      bytes: new Uint8Array([4, 5, 6]),
    })
    expect(conflict).toEqual({ status: 'error', code: 'conflict' })

    // Restore original disk bytes -> save succeeds
    diskBytes = new Uint8Array([1, 2, 3])
    const saved = await service.saveFile({
      mode: 'save',
      reference: opened.file.reference,
      bytes: new Uint8Array([4, 5, 6]),
    })
    expect(saved.status).toBe('saved')
    expect(Array.from(diskBytes)).toEqual([4, 5, 6])
  })
})
