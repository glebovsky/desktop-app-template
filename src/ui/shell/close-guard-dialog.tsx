import { useShellLabels } from '@app/config/shell-labels-context'
import { useAppServices } from '@app/providers'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@ui/primitives/alert-dialog'
import { useEffect, useRef, useState } from 'react'

export function CloseGuardDialog() {
  const { closeGuard } = useAppServices()
  const labels = useShellLabels()
  const [open, setOpen] = useState(false)
  const confirmingRef = useRef(false)

  useEffect(() => {
    return closeGuard.subscribeCloseRequested(() => {
      confirmingRef.current = false
      setOpen(true)
    })
  }, [closeGuard])

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (!nextOpen && !confirmingRef.current) {
      closeGuard.cancelClose()
    }
    if (!nextOpen) {
      confirmingRef.current = false
    }
  }

  const handleDiscard = () => {
    confirmingRef.current = true
    setOpen(false)
    void closeGuard.confirmClose().catch(() => {
      confirmingRef.current = false
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent data-testid="close-guard-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>{labels.closeGuard.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {labels.closeGuard.description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{labels.closeGuard.keepEditing}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleDiscard}>
            {labels.closeGuard.discard}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
