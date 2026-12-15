import { builtInGlassBackdrops } from '@app/config/template-defaults'
import type {
  AppConfig,
  GlassBackdropDefinition,
} from '@app/modules/define-module'
import { useCallback, useMemo } from 'react'

import {
  glassBackdropPreference,
  resolveEffectiveGlassBackdrop,
} from './shell-preferences'
import { usePreference } from './use-preference'

export interface GlassBackdropOptions {
  readonly defaultGlassBackdrop?: string
  readonly glassBackdrops?: readonly GlassBackdropDefinition[]
}

export function useGlassBackdrop(
  config?: Pick<AppConfig, 'defaultGlassBackdrop' | 'glassBackdrops'> &
    GlassBackdropOptions,
) {
  const backdrops =
    config?.glassBackdrops && config.glassBackdrops.length > 0
      ? config.glassBackdrops
      : builtInGlassBackdrops

  const validIds = useMemo(() => backdrops.map((item) => item.id), [backdrops])

  const defaultBackdrop =
    config?.defaultGlassBackdrop &&
    validIds.includes(config.defaultGlassBackdrop)
      ? config.defaultGlassBackdrop
      : (validIds[0] ?? 'sand')

  const [stored, setStored, reset] = usePreference(glassBackdropPreference)
  const effective = resolveEffectiveGlassBackdrop(
    stored,
    defaultBackdrop,
    validIds,
  )

  const setBackdrop = useCallback(
    (nextBackdrop: string) => {
      if (!validIds.includes(nextBackdrop)) return
      setStored({
        backdrop: nextBackdrop === defaultBackdrop ? undefined : nextBackdrop,
        baseBackdrop: defaultBackdrop,
      })
    },
    [defaultBackdrop, setStored, validIds],
  )

  return {
    backdrop: effective.backdrop,
    backdrops,
    defaultBackdrop,
    isOverridden: effective.isOverridden,
    setBackdrop,
    reset,
  } as const
}
