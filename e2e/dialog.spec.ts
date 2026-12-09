import { expect, type Locator, test } from '@playwright/test'

async function requireBoundingBox(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) {
    throw new Error('Expected element to have a bounding box')
  }
  return box
}

test('pins DialogHeader and DialogFooter while scrolling only DialogBody without scrolling the background page', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto('/design-system/components')

  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  const main = page.getByRole('main')
  const openDialogButton = page.getByRole('button', { name: 'Open Dialog' })
  await openDialogButton.click()

  const dialogContent = page.getByTestId('gallery-scrollable-dialog')
  await expect(dialogContent).toBeVisible()
  await expect
    .poll(() =>
      dialogContent.evaluate(
        (el) =>
          el
            .getAnimations()
            .filter(
              (animation: { playState: string }) =>
                animation.playState === 'running',
            ).length,
      ),
    )
    .toBe(0)

  const dialogHeader = dialogContent.locator('[data-slot="dialog-header"]')
  const dialogBody = dialogContent.locator('[data-slot="dialog-body"]')
  const dialogFooter = dialogContent.locator('[data-slot="dialog-footer"]')
  const dialogClose = dialogContent.locator(
    ':scope > [data-slot="dialog-close"]',
  )

  await expect(dialogHeader).toBeVisible()
  await expect(dialogBody).toBeVisible()
  await expect(dialogFooter).toBeVisible()
  await expect(dialogClose).toBeVisible()

  // Verify computed overflow and scrollability: only DialogBody scrolls
  const initialMetrics = await dialogContent.evaluate((contentEl) => {
    const win = contentEl.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    const overlayEl = contentEl.ownerDocument.querySelector(
      '[data-slot="dialog-overlay"]',
    )
    const bodyEl = contentEl.querySelector('[data-slot="dialog-body"]')
    if (!overlayEl || !bodyEl) {
      throw new Error('Expected dialog-overlay and dialog-body elements')
    }
    const overlayStyle = win.getComputedStyle(overlayEl)
    const contentStyle = win.getComputedStyle(contentEl)
    const bodyStyle = win.getComputedStyle(bodyEl)
    return {
      overlayOverflowY: overlayStyle.overflowY,
      overlayOverscroll: overlayStyle.overscrollBehavior,
      contentOverflowY: contentStyle.overflowY,
      contentOverscroll: contentStyle.overscrollBehavior,
      contentScrollHeight: contentEl.scrollHeight,
      contentClientHeight: contentEl.clientHeight,
      contentScrollTop: contentEl.scrollTop,
      bodyOverflowY: bodyStyle.overflowY,
      bodyOverscroll: bodyStyle.overscrollBehavior,
      bodyScrollHeight: bodyEl.scrollHeight,
      bodyClientHeight: bodyEl.clientHeight,
      bodyScrollTop: bodyEl.scrollTop,
    }
  })

  expect(initialMetrics.overlayOverflowY).toBe('hidden')
  expect(initialMetrics.overlayOverscroll).toBe('contain')
  expect(initialMetrics.contentOverflowY).toBe('hidden')
  expect(initialMetrics.contentOverscroll).toBe('contain')
  expect(initialMetrics.contentScrollHeight).toBeLessThanOrEqual(
    initialMetrics.contentClientHeight,
  )
  expect(initialMetrics.contentScrollTop).toBe(0)
  expect(initialMetrics.bodyOverflowY).toBe('auto')
  expect(initialMetrics.bodyOverscroll).toBe('contain')
  expect(initialMetrics.bodyScrollHeight).toBeGreaterThan(
    initialMetrics.bodyClientHeight,
  )

  const initialDialogBox = await requireBoundingBox(dialogContent)
  const initialHeaderBox = await requireBoundingBox(dialogHeader)
  const initialBodyBox = await requireBoundingBox(dialogBody)
  const initialFooterBox = await requireBoundingBox(dialogFooter)
  const initialCloseBox = await requireBoundingBox(dialogClose)
  const firstItem = dialogBody.getByTestId('dialog-check-layer-tokens')
  const lastItem = dialogBody.getByTestId('dialog-check-layer-logging')
  const initialFirstItemBox = await requireBoundingBox(firstItem)
  const mainScrollTopBefore = await main.evaluate((el) => el.scrollTop)

  // At 600px viewport height, max-h-[min(85svh,40rem)] caps height at 85svh (510px)
  expect(initialDialogBox.height).toBeLessThanOrEqual(600 * 0.85 + 1)
  expect(initialDialogBox.y).toBeGreaterThanOrEqual(0)
  expect(initialDialogBox.y + initialDialogBox.height).toBeLessThanOrEqual(600)

  // Header sits at the top of the dialog, footer sits at the bottom, and body sits strictly between them
  expect(Math.abs(initialHeaderBox.y - initialDialogBox.y)).toBeLessThanOrEqual(
    2,
  )
  expect(
    Math.abs(
      initialFooterBox.y +
        initialFooterBox.height -
        (initialDialogBox.y + initialDialogBox.height),
    ),
  ).toBeLessThanOrEqual(2)
  expect(initialBodyBox.y).toBeGreaterThanOrEqual(
    initialHeaderBox.y + initialHeaderBox.height - 1,
  )
  expect(initialBodyBox.y + initialBodyBox.height).toBeLessThanOrEqual(
    initialFooterBox.y + 1,
  )

  // Scroll DialogBody via real mouse wheel input
  await page.mouse.move(
    initialBodyBox.x + initialBodyBox.width / 2,
    initialBodyBox.y + initialBodyBox.height / 2,
  )
  await page.mouse.wheel(0, 600)

  await expect
    .poll(() => dialogBody.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)

  // Scroll all the way to the bottom of DialogBody
  await dialogBody.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect
    .poll(() => dialogBody.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(100)

  // Header, footer, and close button stay pinned at exact coordinates while only body content moves
  expect(await requireBoundingBox(dialogHeader)).toEqual(initialHeaderBox)
  expect(await requireBoundingBox(dialogFooter)).toEqual(initialFooterBox)
  expect(await requireBoundingBox(dialogClose)).toEqual(initialCloseBox)
  expect(await dialogContent.evaluate((el) => el.scrollTop)).toBe(0)
  expect(await main.evaluate((el) => el.scrollTop)).toBe(mainScrollTopBefore)
  expect(
    await main.evaluate((el) => el.ownerDocument.defaultView?.scrollY ?? 0),
  ).toBe(0)

  const scrolledFirstItemBox = await requireBoundingBox(firstItem)
  const scrolledLastItemBox = await requireBoundingBox(lastItem)
  expect(scrolledFirstItemBox.y).toBeLessThan(initialFirstItemBox.y)
  expect(scrolledLastItemBox.y).toBeGreaterThanOrEqual(initialBodyBox.y - 1)
  expect(
    scrolledLastItemBox.y + scrolledLastItemBox.height,
  ).toBeLessThanOrEqual(initialBodyBox.y + initialBodyBox.height + 1)

  // At tall viewports (900px), max-h-[min(85svh,40rem)] caps height at 40rem (640px)
  await page.setViewportSize({ width: 1280, height: 900 })
  const tallViewportDialogBox = await requireBoundingBox(dialogContent)
  expect(tallViewportDialogBox.height).toBeLessThanOrEqual(641)

  // Short dialog shrink-wraps cleanly without collapsing DialogBody to 0px height
  await dialogContent.evaluate((el) => {
    const bodyEl = el.querySelector('[data-slot="dialog-body"]')
    if (!bodyEl) {
      throw new Error('Expected dialog-body element')
    }
    const items = bodyEl.querySelectorAll('[data-testid^="dialog-check-"]')
    for (let i = 1; i < items.length; i += 1) {
      items.item(i)?.remove()
    }
  })

  const shortDialogBox = await requireBoundingBox(dialogContent)
  const shortBodyBox = await requireBoundingBox(dialogBody)
  expect(shortBodyBox.height).toBeGreaterThan(80)
  expect(shortDialogBox.height).toBeLessThan(640)

  await dialogClose.click()
  await expect(dialogContent).toBeHidden()
})
