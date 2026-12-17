import { expect, type Locator, test } from '@playwright/test'

async function requireBoundingBox(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) {
    throw new Error('Expected element to have a bounding box')
  }
  return box
}

async function isSheetSettled(locator: Locator) {
  return locator.evaluate(
    (el) =>
      !el.hasAttribute('data-starting-style') &&
      el
        .getAnimations()
        .every(
          (animation: { playState: string }) =>
            animation.playState !== 'running',
        ),
  )
}

test('pins SheetHeader and SheetFooter while scrolling only SheetBody across side variants', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto('/design-system/components')

  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  const main = page.getByRole('main')
  const openDrawerButton = page.getByRole('button', { name: 'Open Drawer' })
  await openDrawerButton.click()

  const sheetContent = page.getByTestId('gallery-inspector-sheet')
  await expect(sheetContent).toBeVisible()
  await expect
    .poll(async () => {
      if (!(await isSheetSettled(sheetContent))) {
        return -1
      }
      const box = await requireBoundingBox(sheetContent)
      return Math.round(box.x + box.width)
    })
    .toBe(1280)

  const sheetHeader = sheetContent.locator('[data-slot="sheet-header"]')
  const sheetBody = sheetContent.locator('[data-slot="sheet-body"]')
  const sheetFooter = sheetContent.locator('[data-slot="sheet-footer"]')
  const sheetClose = sheetContent.locator(':scope > [data-slot="sheet-close"]')

  await expect(sheetHeader).toBeVisible()
  await expect(sheetBody).toBeVisible()
  await expect(sheetFooter).toBeVisible()
  await expect(sheetClose).toBeVisible()

  // Verify computed overflow and scrollability: only SheetBody scrolls
  const initialMetrics = await sheetContent.evaluate((contentEl) => {
    const win = contentEl.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    const bodyEl = contentEl.querySelector('[data-slot="sheet-body"]')
    if (!bodyEl) {
      throw new Error('Expected sheet-body element')
    }
    const contentStyle = win.getComputedStyle(contentEl)
    const bodyStyle = win.getComputedStyle(bodyEl)
    return {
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

  const initialHeaderBox = await requireBoundingBox(sheetHeader)
  const initialBodyBox = await requireBoundingBox(sheetBody)
  const initialFooterBox = await requireBoundingBox(sheetFooter)
  const initialCloseBox = await requireBoundingBox(sheetClose)
  const firstItem = sheetBody.getByTestId('inspector-check-layer-tokens')
  const lastItem = sheetBody.getByTestId('inspector-check-layer-logging')
  const initialFirstItemBox = await requireBoundingBox(firstItem)
  const mainScrollTopBefore = await main.evaluate((el) => el.scrollTop)

  // Header sits at the top edge, footer sits at the bottom edge, and body sits strictly between them
  expect(Math.round(initialHeaderBox.y)).toBe(0)
  expect(Math.round(initialFooterBox.y + initialFooterBox.height)).toBe(600)
  expect(initialBodyBox.y).toBeGreaterThanOrEqual(
    initialHeaderBox.y + initialHeaderBox.height - 1,
  )
  expect(initialBodyBox.y + initialBodyBox.height).toBeLessThanOrEqual(
    initialFooterBox.y + 1,
  )

  // Scroll SheetBody via real mouse wheel input
  await page.mouse.move(
    initialBodyBox.x + initialBodyBox.width / 2,
    initialBodyBox.y + initialBodyBox.height / 2,
  )
  await page.mouse.wheel(0, 600)

  await expect
    .poll(() => sheetBody.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)

  // Scroll all the way to the bottom of SheetBody
  await sheetBody.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect
    .poll(() => sheetBody.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(100)

  // Header, footer, and close button stay pinned at exact coordinates while only body content moves
  expect(await requireBoundingBox(sheetHeader)).toEqual(initialHeaderBox)
  expect(await requireBoundingBox(sheetFooter)).toEqual(initialFooterBox)
  expect(await requireBoundingBox(sheetClose)).toEqual(initialCloseBox)
  expect(await sheetContent.evaluate((el) => el.scrollTop)).toBe(0)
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

  // Bottom and top sheets cap height at 85svh and keep header + footer pinned while body scrolls
  for (const side of ['bottom', 'top'] as const) {
    await sheetContent.evaluate((el, nextSide) => {
      el.setAttribute('data-side', nextSide)
    }, side)

    const sideBox = await requireBoundingBox(sheetContent)
    const sideHeaderBox = await requireBoundingBox(sheetHeader)
    const sideFooterBox = await requireBoundingBox(sheetFooter)
    const sideBodyMetrics = await sheetBody.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }))

    expect(sideBox.height).toBeLessThanOrEqual(600 * 0.85 + 1)
    expect(sideBodyMetrics.clientHeight).toBeGreaterThan(0)
    expect(sideBodyMetrics.scrollHeight).toBeGreaterThan(
      sideBodyMetrics.clientHeight,
    )
    expect(sideHeaderBox.y).toBeGreaterThanOrEqual(0)
    expect(sideFooterBox.y + sideFooterBox.height).toBeLessThanOrEqual(601)
  }

  // Short bottom sheet does not collapse SheetBody to 0px height under h-auto + max-h-[85svh]
  await sheetContent.evaluate((el) => {
    el.setAttribute('data-side', 'bottom')
    const bodyEl = el.querySelector('[data-slot="sheet-body"]')
    if (!bodyEl) {
      throw new Error('Expected sheet-body element')
    }
    const items = bodyEl.querySelectorAll('[data-testid^="inspector-check-"]')
    for (let i = 1; i < items.length; i += 1) {
      items.item(i)?.remove()
    }
  })

  const shortSheetBox = await requireBoundingBox(sheetContent)
  const shortBodyBox = await requireBoundingBox(sheetBody)
  expect(shortBodyBox.height).toBeGreaterThan(80)
  expect(shortSheetBox.height).toBeLessThan(600 * 0.85)

  await sheetClose.click()
  await expect(sheetContent).toBeHidden()
})

test('preserves full-height mobile sidebar Sheet layout without double scrollbars', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/design-system/components')

  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Toggle Sidebar' }).click()

  const mobileSheet = page.locator('[data-mobile="true"]')
  await expect(mobileSheet).toBeVisible()
  await expect
    .poll(async () => {
      if (!(await isSheetSettled(mobileSheet))) {
        return -1
      }
      return Math.round((await requireBoundingBox(mobileSheet)).x)
    })
    .toBe(0)

  const sheetBox = await requireBoundingBox(mobileSheet)
  expect(Math.round(sheetBox.height)).toBe(844)
  expect(Math.round(sheetBox.width)).toBe(288)

  // Close button stays hidden on mobile sidebar sheet via [&>button]:hidden
  const closeButton = mobileSheet.locator(':scope > [data-slot="sheet-close"]')
  await expect(closeButton).toBeHidden()

  // Mobile sidebar manages its own full-height column without overflowing the Sheet container
  const mobileMetrics = await mobileSheet.evaluate((sheetEl) => {
    const sidebarContentEl = sheetEl.querySelector(
      '[data-slot="sidebar-content"]',
    )
    if (!sidebarContentEl) {
      throw new Error('Expected sidebar-content in mobile sheet')
    }
    return {
      sheetHeight: sheetEl.getBoundingClientRect().height,
      sheetScrollHeight: sheetEl.scrollHeight,
      sheetClientHeight: sheetEl.clientHeight,
      sidebarContentHeight: sidebarContentEl.getBoundingClientRect().height,
      sidebarContentBottom: sidebarContentEl.getBoundingClientRect().bottom,
    }
  })

  expect(Math.round(mobileMetrics.sheetHeight)).toBe(844)
  expect(mobileMetrics.sheetScrollHeight).toBeLessThanOrEqual(
    mobileMetrics.sheetClientHeight,
  )
  expect(mobileMetrics.sidebarContentHeight).toBeGreaterThan(0)
  expect(mobileMetrics.sidebarContentBottom).toBeLessThanOrEqual(844)

  const footerToggleBox = await requireBoundingBox(
    mobileSheet.getByTestId('sidebar-footer-toggle'),
  )
  expect(footerToggleBox.y + footerToggleBox.height).toBeLessThanOrEqual(844)

  await page.keyboard.press('Escape')
  await expect(mobileSheet).toBeHidden()
})

test('interpolates SheetContent translate slide without transitioning backdrop-filter', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto('/design-system/components')

  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Open Drawer' }).click()

  const sheetContent = page.getByTestId('gallery-inspector-sheet')
  await expect(sheetContent).toBeVisible()

  const transitionProps = await sheetContent.evaluate((el) => {
    const win = el.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    return win
      .getComputedStyle(el)
      .transitionProperty.split(',')
      .map((prop: string) => prop.trim())
  })

  expect(transitionProps).toEqual(
    expect.arrayContaining(['transform', 'translate', 'opacity']),
  )
  expect(transitionProps).not.toContain('all')
  expect(transitionProps).not.toContain('backdrop-filter')
  expect(transitionProps).not.toContain('box-shadow')

  // Wait for the open slide transition to finish before measuring the close slide
  await expect
    .poll(async () => {
      if (!(await isSheetSettled(sheetContent))) {
        return -1
      }
      const box = await requireBoundingBox(sheetContent)
      return Math.round(box.x + box.width)
    })
    .toBe(1280)

  // Trigger a close and inspect the active `translate` CSSTransition at its
  // midpoint on the `[data-ending-style]` commit microtask. Scrubbing the real
  // browser transition avoids racing a 200ms slide against real-time rAF ticks,
  // which can stall past 200ms in software-rendered Linux WebKit on CI.
  const settledX = (await requireBoundingBox(sheetContent)).x
  const slideResult = await sheetContent.evaluate((el, startX) => {
    const win = el.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    const closeButton = el.querySelector(
      ':scope > [data-slot="sheet-close"]',
    ) as {
      click?: () => void
    } | null
    const triggerClose = closeButton?.click?.bind(closeButton)
    if (!triggerClose) {
      throw new Error('Expected sheet-close button')
    }

    type TransitionAnimation = {
      transitionProperty?: string
      currentTime: number | null
      effect: { getTiming: () => { duration?: number | string } } | null
      pause: () => void
      play: () => void
    }

    const inspectClosingTransition = () => {
      const animations =
        el.getAnimations() as unknown as ReadonlyArray<TransitionAnimation>
      const transitionProperties = animations
        .map((anim) => anim.transitionProperty)
        .filter((prop): prop is string => typeof prop === 'string')
      const translateAnim = animations.find(
        (anim) => anim.transitionProperty === 'translate',
      )

      const startRect = el.getBoundingClientRect()
      let durationMs = 0
      let midRect = startRect

      if (translateAnim) {
        const rawDuration = translateAnim.effect?.getTiming().duration
        durationMs = typeof rawDuration === 'number' ? rawDuration : 0
        translateAnim.pause()
        try {
          translateAnim.currentTime = durationMs / 2
          midRect = el.getBoundingClientRect()
          translateAnim.currentTime = 0
        } finally {
          translateAnim.play()
        }
      }

      return {
        transitionProperties,
        durationMs,
        sawTranslateTransition: Boolean(translateAnim),
        didNotSnapImmediately:
          startRect.width > 0 && Math.abs(startRect.x - startX) < 1,
        sawIntermediateX:
          midRect.width > 0 &&
          midRect.x > startX + 1 &&
          midRect.x < startX + 39,
      }
    }

    return new Promise<ReturnType<typeof inspectClosingTransition>>(
      (resolve, reject) => {
        const timeoutId = win.setTimeout(() => {
          observer.disconnect()
          reject(
            new Error(
              'Timed out waiting for SheetContent [data-ending-style] on close',
            ),
          )
        }, 10_000)

        const observer = new win.MutationObserver(() => {
          if (!el.hasAttribute('data-ending-style')) {
            return
          }
          win.clearTimeout(timeoutId)
          observer.disconnect()
          try {
            resolve(inspectClosingTransition())
          } catch (error) {
            reject(error)
          }
        })

        observer.observe(el, {
          attributes: true,
          attributeFilter: ['data-ending-style'],
        })
        triggerClose()
      },
    )
  }, settledX)

  expect(slideResult.sawTranslateTransition).toBe(true)
  expect(slideResult.durationMs).toBeGreaterThan(0)
  expect(slideResult.transitionProperties).not.toContain('backdrop-filter')
  expect(slideResult.transitionProperties).not.toContain('box-shadow')
  expect(slideResult.didNotSnapImmediately).toBe(true)
  expect(slideResult.sawIntermediateX).toBe(true)
  await expect(sheetContent).toBeHidden()
})

test('renders full-width side sheets and 16px CommandPalette input on mobile viewports', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/design-system/components')

  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  // Default right-side SheetContent takes full width (390px) below sm
  await page.getByRole('button', { name: 'Open Drawer' }).click()
  const sheetContent = page.getByTestId('gallery-inspector-sheet')
  await expect(sheetContent).toBeVisible()
  await expect
    .poll(async () => {
      if (!(await isSheetSettled(sheetContent))) {
        return -1
      }
      return Math.round((await requireBoundingBox(sheetContent)).width)
    })
    .toBe(390)

  // Above sm (1280px), the default right-side SheetContent stays capped at sm:max-w-sm (384px)
  await page.setViewportSize({ width: 1280, height: 600 })
  await expect
    .poll(async () =>
      Math.round((await requireBoundingBox(sheetContent)).width),
    )
    .toBe(384)

  await page.keyboard.press('Escape')
  await expect(sheetContent).toBeHidden()

  // Between sm (640px) and md (768px), the mobile sidebar still honors w-(--sidebar-width) (18rem = 288px)
  await page.setViewportSize({ width: 680, height: 844 })
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click()
  const mobileSidebar = page.locator('[data-mobile="true"]')
  await expect(mobileSidebar).toBeVisible()
  await expect
    .poll(async () => {
      if (!(await isSheetSettled(mobileSidebar))) {
        return -1
      }
      return Math.round((await requireBoundingBox(mobileSidebar)).width)
    })
    .toBe(288)
  await page.keyboard.press('Escape')
  await expect(mobileSidebar).toBeHidden()

  // CommandPalette search input computes to 16px on mobile (< md) and 14px on desktop (>= md)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.keyboard.press('ControlOrMeta+k')
  const palette = page.getByTestId('command-palette')
  await expect(palette).toBeVisible()
  const searchInput = palette.getByRole('combobox', {
    name: 'Search commands',
  })
  await expect(searchInput).toHaveCSS('font-size', '16px')

  await page.setViewportSize({ width: 1280, height: 600 })
  await expect(searchInput).toHaveCSS('font-size', '14px')

  await page.keyboard.press('Escape')
  await expect(palette).toBeHidden()
})
