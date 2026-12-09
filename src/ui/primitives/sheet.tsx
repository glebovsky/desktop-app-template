import { Dialog as SheetPrimitive } from '@base-ui/react/dialog'
import { cn } from '@ui/lib/utils'
import { Button } from '@ui/primitives/button'
import { XIcon } from 'lucide-react'
import {
  Children,
  type ComponentProps,
  cloneElement,
  type ElementType,
  Fragment,
  isValidElement,
  type ReactNode,
} from 'react'

function Sheet({ ...props }: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({ className, ...props }: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        'fixed inset-0 z-50 overflow-hidden overscroll-contain bg-black/10 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs',
        className,
      )}
      {...props}
    />
  )
}

function flattenFragments(children: ReactNode): ReactNode[] {
  const result: ReactNode[] = []
  for (const child of Children.toArray(children)) {
    if (
      isValidElement<{ children?: ReactNode }>(child) &&
      child.type === Fragment
    ) {
      result.push(...flattenFragments(child.props.children))
    } else {
      result.push(child)
    }
  }
  return result
}

function isSheetSlot(
  node: ReactNode,
  component: ElementType,
  slotName: string,
): boolean {
  if (!isValidElement<{ 'data-slot'?: string }>(node)) {
    return false
  }
  return node.type === component || node.props['data-slot'] === slotName
}

function isSheetHeader(node: ReactNode): boolean {
  return isSheetSlot(node, SheetHeader, 'sheet-header')
}

function isSheetBody(node: ReactNode): boolean {
  return isSheetSlot(node, SheetBody, 'sheet-body')
}

function isSheetFooter(node: ReactNode): boolean {
  return isSheetSlot(node, SheetFooter, 'sheet-footer')
}

function wrapUnwrappedBodyRuns(nodes: ReactNode[]): ReactNode[] {
  const output: ReactNode[] = []
  let pendingBody: ReactNode[] = []
  let bodyGroupIndex = 0

  const flushBody = () => {
    if (pendingBody.length === 0) {
      return
    }
    output.push(
      <div
        key={`__sheet-body-${bodyGroupIndex}`}
        data-slot="sheet-body"
        className="min-h-0 min-w-0 flex-auto overflow-y-auto overscroll-contain"
      >
        {pendingBody}
      </div>,
    )
    bodyGroupIndex += 1
    pendingBody = []
  }

  for (const node of nodes) {
    if (isSheetHeader(node) || isSheetFooter(node)) {
      flushBody()
      output.push(node)
    } else {
      pendingBody.push(node)
    }
  }
  flushBody()

  return output
}

function renderSheetChildren(children: ReactNode): ReactNode {
  const flatChildren = flattenFragments(children)
  if (flatChildren.length === 0) {
    return children
  }

  if (flatChildren.some(isSheetBody)) {
    return children
  }

  if (flatChildren.length === 1) {
    const onlyChild = flatChildren[0]
    if (
      isValidElement<{ children?: ReactNode }>(onlyChild) &&
      onlyChild.type === 'form'
    ) {
      const formChildren = flattenFragments(onlyChild.props.children)
      if (formChildren.some(isSheetBody)) {
        return children
      }
      if (
        formChildren.some((node) => isSheetHeader(node) || isSheetFooter(node))
      ) {
        return cloneElement(
          onlyChild,
          undefined,
          wrapUnwrappedBodyRuns(formChildren),
        )
      }
    }
  }

  const hasHeaderOrFooter = flatChildren.some(
    (node) => isSheetHeader(node) || isSheetFooter(node),
  )

  if (
    !hasHeaderOrFooter &&
    flatChildren.some(
      (node) => isValidElement(node) && typeof node.type !== 'string',
    )
  ) {
    return children
  }

  return wrapUnwrappedBodyRuns(flatChildren)
}

function SheetContent({
  className,
  children,
  side = 'right',
  showCloseButton = true,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: 'top' | 'right' | 'bottom' | 'left'
  showCloseButton?: boolean
}) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        data-side={side}
        data-show-close={showCloseButton ? '' : undefined}
        className={cn(
          'group/sheet-content fixed z-50 flex flex-col overflow-hidden overscroll-contain bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out data-ending-style:opacity-0 data-starting-style:opacity-0',
          'data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:max-h-[85svh] data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem]',
          'data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=left]:sm:max-w-sm',
          'data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=right]:sm:max-w-sm',
          'data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:max-h-[85svh] data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem]',
          '[&>form:has([data-slot=sheet-header],[data-slot=sheet-body],[data-slot=sheet-footer])]:flex [&>form:has([data-slot=sheet-header],[data-slot=sheet-body],[data-slot=sheet-footer])]:min-h-0 [&>form:has([data-slot=sheet-header],[data-slot=sheet-body],[data-slot=sheet-footer])]:flex-auto [&>form:has([data-slot=sheet-header],[data-slot=sheet-body],[data-slot=sheet-footer])]:flex-col',
          '[&:not(:has([data-slot=sheet-body]))>:not([data-slot=sheet-header]):not([data-slot=sheet-footer]):not([data-slot=sheet-close]):not(form:has([data-slot=sheet-header],[data-slot=sheet-footer]))]:min-h-0 [&:not(:has([data-slot=sheet-body]))>:not([data-slot=sheet-header]):not([data-slot=sheet-footer]):not([data-slot=sheet-close]):not(form:has([data-slot=sheet-header],[data-slot=sheet-footer]))]:min-w-0 [&:not(:has([data-slot=sheet-body]))>:not([data-slot=sheet-header]):not([data-slot=sheet-footer]):not([data-slot=sheet-close]):not(form:has([data-slot=sheet-header],[data-slot=sheet-footer]))]:flex-auto [&:not(:has([data-slot=sheet-body]))>:not([data-slot=sheet-header]):not([data-slot=sheet-footer]):not([data-slot=sheet-close]):not(form:has([data-slot=sheet-header],[data-slot=sheet-footer]))]:overflow-y-auto [&:not(:has([data-slot=sheet-body]))>:not([data-slot=sheet-header]):not([data-slot=sheet-footer]):not([data-slot=sheet-close]):not(form:has([data-slot=sheet-header],[data-slot=sheet-footer]))]:overscroll-contain',
          className,
        )}
        {...props}
      >
        {renderSheetChildren(children)}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-3 end-3 z-10"
                size="icon-sm"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Popup>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn(
        'flex shrink-0 flex-col gap-0.5 border-b p-4 group-data-[show-close]/sheet-content:pe-12',
        className,
      )}
      {...props}
    />
  )
}

function SheetBody({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-body"
      className={cn(
        'min-h-0 min-w-0 flex-auto overflow-y-auto overscroll-contain p-4',
        className,
      )}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        'mt-auto flex shrink-0 flex-col gap-2 border-t p-4',
        className,
      )}
      {...props}
    />
  )
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        'font-heading text-base font-medium text-foreground',
        className,
      )}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
}
