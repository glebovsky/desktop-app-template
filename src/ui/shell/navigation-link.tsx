import { useAppServices } from '@app/providers'
import { Link } from '@tanstack/react-router'
import { type ComponentPropsWithoutRef, useEffect, useState } from 'react'

interface NavigationLinkProps
  extends Omit<ComponentPropsWithoutRef<'a'>, 'href'> {
  readonly to: string
  readonly exact?: boolean
}

export function NavigationLink({
  to,
  exact = false,
  ...props
}: NavigationLinkProps) {
  const { platform } = useAppServices()
  const [reducedMotion, setReducedMotion] = useState(() =>
    platform.prefersReducedMotion(),
  )

  useEffect(
    () => platform.subscribeReducedMotion(setReducedMotion),
    [platform],
  )

  return (
    <Link
      to={to}
      activeOptions={exact ? { exact: true } : undefined}
      viewTransition={!reducedMotion}
      {...props}
    />
  )
}
