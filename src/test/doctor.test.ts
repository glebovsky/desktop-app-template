import { describe, expect, test } from 'vitest'

import { runDoctor } from '../../scripts/doctor.mjs'

describe('scripts/doctor.mjs', () => {
  test('passes when all required web and desktop checks succeed', () => {
    const lines: string[] = []
    const passed = runDoctor({
      platform: 'linux',
      execute: (command: string, args: string[]) => {
        if (command === 'pnpm' && args[0] === '--version') return '10.15.0'
        if (command === 'pnpm' && args[1] === 'tauri' && args[2] === 'info') {
          return '[✔] Tauri CLI'
        }
        return 'ok'
      },
      write: (line: string) => lines.push(line),
    })

    expect(passed).toBe(true)
    expect(lines.at(-1)).toContain('Environment checks passed')
  })

  test('fails on darwin when Xcode or pinned pnpm version is missing', () => {
    const lines: string[] = []
    const passed = runDoctor({
      platform: 'darwin',
      execute: (command: string, args: string[]) => {
        if (command === 'pnpm' && args[0] === '--version') return '9.0.0'
        if (command === 'xcodebuild') throw new Error('missing xcode')
        return 'ok'
      },
      write: (line: string) => lines.push(line),
    })

    expect(passed).toBe(false)
    expect(lines.some((line) => line.includes('[missing] pnpm 10.15.0'))).toBe(
      true,
    )
    expect(lines.some((line) => line.includes('[missing] Xcode'))).toBe(true)
  })
})
