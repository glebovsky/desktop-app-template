import { formatLabel } from '@app/config/shell-labels'
import { useShellLabels } from '@app/config/shell-labels-context'
import { useUpdates } from '@app/updates/use-updates'
import { toast } from '@ui/primitives/sonner'
import { useEffect, useRef } from 'react'

const UPDATE_TOAST_ID = 'app-update-notification'

export function UpdateNotifier() {
  const { state, applyUpdate, dismiss } = useUpdates()
  const labels = useShellLabels()
  const statusRef = useRef(state.status)
  const hasActiveToastRef = useRef(false)
  const unmountedRef = useRef(false)

  statusRef.current = state.status

  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
      if (hasActiveToastRef.current) {
        hasActiveToastRef.current = false
        toast.dismiss(UPDATE_TOAST_ID)
      }
    }
  }, [])

  useEffect(() => {
    const updateLabels = labels.updates
    const dismissActiveToast = () => {
      if (hasActiveToastRef.current) {
        hasActiveToastRef.current = false
        toast.dismiss(UPDATE_TOAST_ID)
      }
    }

    switch (state.status) {
      case 'available': {
        const isWebReload = state.actionKind === 'reload'
        const title = isWebReload
          ? updateLabels.webAvailableTitle
          : updateLabels.desktopAvailableTitle
        const description = isWebReload
          ? state.nextVersion
            ? formatLabel(updateLabels.webAvailableVersionDescription, {
                version: state.nextVersion,
              })
            : updateLabels.webAvailableDescription
          : state.nextVersion
            ? formatLabel(updateLabels.desktopAvailableDescription, {
                version: state.nextVersion,
              })
            : updateLabels.desktopAvailableFallbackDescription
        const actionLabel = isWebReload
          ? updateLabels.webAction
          : updateLabels.desktopAction

        toast.info(title, {
          id: UPDATE_TOAST_ID,
          description,
          duration: Number.POSITIVE_INFINITY,
          dismissible: true,
          action: {
            label: actionLabel,
            onClick: (event) => {
              event.preventDefault()
              void applyUpdate()
            },
          },
          cancel: {
            label: updateLabels.dismiss,
            onClick: () => {
              hasActiveToastRef.current = false
              dismiss()
            },
          },
          onDismiss: () => {
            hasActiveToastRef.current = false
            if (statusRef.current === 'available' && !unmountedRef.current) {
              dismiss()
            }
          },
        })
        hasActiveToastRef.current = true
        return
      }

      case 'downloading': {
        const { downloadedBytes, totalBytes } = state.progress
        const title =
          totalBytes !== null && totalBytes > 0
            ? formatLabel(updateLabels.downloadingProgress, {
                percent: Math.min(
                  100,
                  Math.max(0, Math.round((downloadedBytes / totalBytes) * 100)),
                ),
              })
            : updateLabels.downloading

        toast.loading(title, {
          id: UPDATE_TOAST_ID,
          description: undefined,
          duration: Number.POSITIVE_INFINITY,
          dismissible: false,
          action: undefined,
          cancel: undefined,
          onDismiss: undefined,
        })
        hasActiveToastRef.current = true
        return
      }

      case 'installing': {
        toast.loading(updateLabels.installing, {
          id: UPDATE_TOAST_ID,
          description: undefined,
          duration: Number.POSITIVE_INFINITY,
          dismissible: false,
          action: undefined,
          cancel: undefined,
          onDismiss: undefined,
        })
        hasActiveToastRef.current = true
        return
      }

      case 'up-to-date': {
        if (!state.manual) {
          dismissActiveToast()
          return
        }
        toast.success(updateLabels.upToDate, {
          id: UPDATE_TOAST_ID,
          description: state.currentVersion
            ? formatLabel(updateLabels.upToDateDescription, {
                version: state.currentVersion,
              })
            : undefined,
          duration: 4000,
          dismissible: true,
          action: undefined,
          cancel: undefined,
          onDismiss: undefined,
        })
        hasActiveToastRef.current = true
        return
      }

      case 'error': {
        if (!state.manual) {
          dismissActiveToast()
          return
        }
        toast.error(updateLabels.errorTitle, {
          id: UPDATE_TOAST_ID,
          description: state.message || undefined,
          duration: 5000,
          dismissible: true,
          action: undefined,
          cancel: undefined,
          onDismiss: undefined,
        })
        hasActiveToastRef.current = true
        return
      }

      case 'idle':
      case 'unconfigured': {
        dismissActiveToast()
        return
      }

      case 'checking': {
        return
      }
    }
  }, [applyUpdate, dismiss, labels, state])

  return null
}
