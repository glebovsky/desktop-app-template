import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'

import { Code } from './code'

describe('Code primitive', () => {
  test('renders a semantic <code> element with data-slot and default token classes', () => {
    render(<Code>src/theme/prose.css</Code>)

    const code = screen.getByText('src/theme/prose.css')
    expect(code.tagName).toBe('CODE')
    expect(code).toHaveAttribute('data-slot', 'code')
    expect(code).toHaveClass(
      'rounded',
      'bg-muted',
      'px-1.5',
      'py-0.5',
      'font-mono',
      'text-xs',
      'text-foreground',
    )
  })

  test('merges custom className via cn() and forwards HTML attributes', () => {
    render(
      <Code id="token-name" className="text-sm text-muted-foreground">
        --surface
      </Code>,
    )

    const code = screen.getByText('--surface')
    expect(code).toHaveAttribute('id', 'token-name')
    expect(code).toHaveClass('font-mono', 'text-sm', 'text-muted-foreground')
    expect(code).not.toHaveClass('text-xs', 'text-foreground')
  })
})
