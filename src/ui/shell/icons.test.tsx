import { defineModule } from '@app/modules/define-module'
import { render } from '@testing-library/react'
import { RocketIcon } from 'lucide-react'
import { memo, type SVGProps } from 'react'
import { describe, expect, test } from 'vitest'
import { AppIcon } from './icons'

function CustomIcon(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" data-testid="custom-icon" {...props} />
}

const MemoIcon = memo(CustomIcon)

describe('AppIcon', () => {
  test.each([
    ['a built-in icon ID', 'users', '.lucide-users'],
    ['a lucide component', RocketIcon, '.lucide-rocket'],
    ['a custom SVG component', CustomIcon, '[data-testid="custom-icon"]'],
    ['a memoized component', MemoIcon, '[data-testid="custom-icon"]'],
  ] as const)(
    'renders %s with className and aria-hidden',
    (_, icon, selector) => {
      const { container } = render(<AppIcon icon={icon} className="size-4" />)

      expect(container.querySelectorAll('svg')).toHaveLength(1)
      const svg = container.querySelector(selector)
      expect(svg).toHaveClass('size-4')
      expect(svg).toHaveAttribute('aria-hidden', 'true')
    },
  )

  test('rejects unknown icon IDs and components with unmet required props at typecheck', () => {
    const base = {
      id: 'x',
      label: 'X',
      path: '/x',
      navGroup: 'primary',
    } as const

    // @ts-expect-error -- built-in icon IDs are a closed union
    defineModule({ ...base, icon: 'user' })
    // @ts-expect-error -- the shell passes only className and aria-hidden
    defineModule({ ...base, icon: (props: { title: string }) => props.title })
  })
})
