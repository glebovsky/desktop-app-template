import { useEffect } from 'react'

import { useAppServices } from '../providers'

export function useCloseGuard(active: boolean): void {
  const { closeGuard } = useAppServices()

  useEffect(() => {
    if (!active) return
    return closeGuard.register()
  }, [active, closeGuard])
}
