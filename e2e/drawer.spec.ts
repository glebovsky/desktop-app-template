import { expect, type Locator, test } from '@playwright/test'

async function requireBoundingBox(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) {
    throw new Error('Expected element to have a bounding box')
  }
  return box
}

async function waitForDrawerSettled(drawer: Locator) {
  await expect(drawer).toBeVisible()
  await expect(drawer).not.toHaveAttribute('data-starting-style')
  await expect(drawer).not.toHaveAttribute('data-ending-style')
  await expect
    .poll(() =>
      drawer.evaluate((el) => {
        const win = el.ownerDocument.defaultView
        if (!win) return false
        const rect = el.getBoundingClientRect()
        return rect.top < win.innerHeight && rect.left < win.innerWidth
      }),
    )
    .toBe(true)
}

test('floats side Swipe Drawer inset from top, right, and bottom edges on desktop and dismisses via handle drag', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/design-system/components')

  await page.getByRole('button', { name: 'Swipe Drawer' }).click()
  const drawer = page.getByTestId('gallery-swipe-drawer')
  await waitForDrawerSettled(drawer)

  const box = await requireBoundingBox(drawer)
  expect(box.y).toBeGreaterThanOrEqual(6)
  expect(1280 - (box.x + box.width)).toBeGreaterThanOrEqual(6)
  expect(800 - (box.y + box.height)).toBeGreaterThanOrEqual(6)

  // Desktop mouse drag on the exposed swipe handle dismisses the drawer
  const handle = drawer.locator('[data-slot="drawer-swipe-handle"]')
  const handleBox = await requireBoundingBox(handle)
  const startX = handleBox.x + handleBox.width / 2
  const startY = handleBox.y + handleBox.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + 320, startY, { steps: 10 })
  await page.mouse.up()
  await expect(drawer).not.toBeVisible()
})

test('keeps snap-point drawer focus stops onscreen, respects reduced motion, resets snap point on confirm, and discards unconfirmed edits on Cancel', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/design-system/components')

  const trigger = page.getByRole('button', { name: 'Snap Drawer' })
  await trigger.click()

  const drawer = page.getByTestId('gallery-snap-drawer')
  await waitForDrawerSettled(drawer)

  // Reduced motion suppresses entry transitions
  const motionStyles = await drawer.evaluate((popupEl) => {
    const win = popupEl.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    const overlayEl = popupEl.ownerDocument.querySelector(
      '[data-slot="drawer-overlay"]',
    )
    const popupStyle = win.getComputedStyle(popupEl)
    const overlayStyle = overlayEl ? win.getComputedStyle(overlayEl) : null
    return {
      popupProperty: popupStyle.transitionProperty,
      popupDuration: popupStyle.transitionDuration,
      overlayProperty: overlayStyle?.transitionProperty ?? null,
      overlayDuration: overlayStyle?.transitionDuration ?? null,
    }
  })
  expect(motionStyles.popupProperty).toBe('none')
  expect(motionStyles.popupDuration).toBe('0s')
  expect(motionStyles.overlayProperty).toBe('none')
  expect(motionStyles.overlayDuration).toBe('0s')

  // Accessible radiogroup name
  await expect(
    drawer.getByRole('radiogroup', { name: 'Schedule snapshot sync' }),
  ).toBeVisible()

  const initialBox = await requireBoundingBox(drawer)
  expect(initialBox.y).toBeGreaterThan(350)
  expect(initialBox.y).toBeLessThan(550)

  // Painted snap surface preserves the bottom floating inset at partial snap
  const snapSurface = drawer.locator('[data-slot="drawer-surface"]')
  const partialSurfaceBox = await requireBoundingBox(snapSurface)
  expect(
    800 - (partialSurfaceBox.y + partialSurfaceBox.height),
  ).toBeGreaterThanOrEqual(6)

  // Partially open snap drawer must keep every Tab stop (including footer Cancel) inside the viewport
  const cancelButton = drawer.getByRole('button', { name: 'Cancel' })
  const confirmButton = drawer.getByRole('button', { name: 'Confirm Schedule' })

  for (let step = 0; step < 6; step += 1) {
    await page.keyboard.press('Tab')
    const activeRect = await drawer.evaluate((popupEl) => {
      const doc = popupEl.ownerDocument
      const win = doc.defaultView
      const el = doc.activeElement
      if (!el || !win) return null
      const rect = el.getBoundingClientRect()
      return {
        top: rect.top,
        bottom: rect.bottom,
        viewportHeight: win.innerHeight,
      }
    })
    expect(activeRect).not.toBeNull()
    expect(activeRect?.top ?? -1).toBeGreaterThanOrEqual(0)
    expect(activeRect?.bottom ?? Infinity).toBeLessThanOrEqual(
      (activeRect?.viewportHeight ?? 800) + 1,
    )
  }

  const cancelBox = await requireBoundingBox(cancelButton)
  expect(cancelBox.y).toBeGreaterThanOrEqual(0)
  expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(800)

  // Drag handle upward to expand, verify footer stays anchored near viewport bottom during drag
  const handle = drawer.locator('[data-slot="drawer-swipe-handle"]')
  const handleBox = await requireBoundingBox(handle)
  const startX = handleBox.x + handleBox.width / 2
  const startY = handleBox.y + handleBox.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX, startY - 300, { steps: 10 })

  const midDragCancelBox = await requireBoundingBox(cancelButton)
  expect(midDragCancelBox.y + midDragCancelBox.height).toBeGreaterThan(730)
  expect(midDragCancelBox.y + midDragCancelBox.height).toBeLessThanOrEqual(801)

  await page.mouse.up()
  await expect
    .poll(async () => (await requireBoundingBox(drawer)).y)
    .toBeLessThan(initialBox.y - 200)

  // Painted snap surface preserves the bottom floating inset at full snap too
  const expandedSurfaceBox = await requireBoundingBox(snapSurface)
  expect(
    800 - (expandedSurfaceBox.y + expandedSurfaceBox.height),
  ).toBeGreaterThanOrEqual(6)

  // Confirm "Next idle slot" from expanded state -> reopening should reset to initial partial snap point
  await drawer.getByRole('radio', { name: /Next idle slot/i }).click()
  await confirmButton.click()
  await expect(drawer).not.toBeVisible()

  await trigger.click()
  await waitForDrawerSettled(drawer)
  await expect
    .poll(async () =>
      Math.abs((await requireBoundingBox(drawer)).y - initialBox.y),
    )
    .toBeLessThanOrEqual(4)
  await expect(
    drawer.getByRole('radio', { name: /Next idle slot/i }),
  ).toBeChecked()

  // Pick "Nightly archive", then Cancel -> should discard draft edit
  await drawer.getByRole('radio', { name: /Nightly archive/i }).click()
  await cancelButton.click()
  await expect(drawer).not.toBeVisible()

  await trigger.click()
  await waitForDrawerSettled(drawer)
  await expect(
    drawer.getByRole('radio', { name: /Next idle slot/i }),
  ).toBeChecked()
})

test('keeps drawer footer reachable on short 320x256 viewports via real scrolling and across live viewport resizes', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 256 })
  await page.goto('/design-system/components')

  await page.getByRole('button', { name: 'Snap Drawer' }).click()
  const drawer = page.getByTestId('gallery-snap-drawer')
  await waitForDrawerSettled(drawer)

  const drawerContent = drawer.locator('[data-slot="drawer-content"]')
  const contentOverflowY = await drawerContent.evaluate((el) => {
    const win = el.ownerDocument.defaultView
    if (!win) throw new Error('Expected defaultView')
    return win.getComputedStyle(el).overflowY
  })
  expect(['auto', 'scroll']).toContain(contentOverflowY)

  const cancelButton = drawer.getByRole('button', { name: 'Cancel' })
  let cancelBox = await requireBoundingBox(cancelButton)
  if (cancelBox.y + cancelBox.height > 256) {
    const contentBox = await requireBoundingBox(drawerContent)
    await page.mouse.move(
      contentBox.x + contentBox.width / 2,
      contentBox.y + contentBox.height / 2,
    )
    await page.mouse.wheel(0, 300)
    await expect
      .poll(async () => {
        const box = await requireBoundingBox(cancelButton)
        return box.y + box.height
      })
      .toBeLessThanOrEqual(256)
    cancelBox = await requireBoundingBox(cancelButton)
  }
  expect(cancelBox.y).toBeGreaterThanOrEqual(0)
  expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(256)

  await cancelButton.click()
  await expect(drawer).not.toBeVisible()

  // Open at 1280x1024 then resize down to 320x256 while open: content must remain usable
  await page.setViewportSize({ width: 1280, height: 1024 })
  await page.getByRole('button', { name: 'Snap Drawer' }).click()
  await waitForDrawerSettled(drawer)

  await page.setViewportSize({ width: 320, height: 256 })
  await expect
    .poll(async () => (await requireBoundingBox(drawerContent)).height)
    .toBeGreaterThanOrEqual(150)

  const resizedCancelBox = await requireBoundingBox(cancelButton)
  expect(resizedCancelBox.y).toBeGreaterThanOrEqual(0)
  expect(resizedCancelBox.y + resizedCancelBox.height).toBeLessThanOrEqual(256)
})

test('renders an opaque Canvas drawer surface in Glass palette under forced-colors', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/design-system/components')

  await page.locator('html').evaluate((htmlEl) => {
    htmlEl.setAttribute('data-palette', 'glass')
  })

  await page.getByRole('button', { name: 'Swipe Drawer' }).click()
  const drawer = page.getByTestId('gallery-swipe-drawer')
  await waitForDrawerSettled(drawer)

  const colors = await drawer.evaluate((popupEl) => {
    const doc = popupEl.ownerDocument
    const win = doc.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    const probe = doc.createElement('div')
    probe.style.backgroundColor = 'Canvas'
    doc.body.appendChild(probe)
    let canvasBg: string
    try {
      canvasBg = win.getComputedStyle(probe).backgroundColor
    } finally {
      probe.remove()
    }
    const bg = win.getComputedStyle(popupEl).backgroundColor
    return { canvasBg, bg }
  })

  expect(colors.bg).toBe(colors.canvasBg)
})

test('preserves full-height mobile sidebar Drawer layout without double scrollbars', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/design-system/components')

  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Toggle Sidebar' }).click()

  const mobileSidebar = page.locator('[data-mobile="true"]')
  await waitForDrawerSettled(mobileSidebar)
  await expect
    .poll(async () => Math.round((await requireBoundingBox(mobileSidebar)).x))
    .toBe(0)

  const sidebarBox = await requireBoundingBox(mobileSidebar)
  expect(Math.round(sidebarBox.height)).toBe(844)
  expect(Math.round(sidebarBox.width)).toBe(288)

  const mobileMetrics = await mobileSidebar.evaluate((drawerEl) => {
    const sidebarContentEl = drawerEl.querySelector(
      '[data-slot="sidebar-content"]',
    )
    if (!sidebarContentEl) {
      throw new Error('Expected sidebar-content in mobile sidebar drawer')
    }
    return {
      drawerHeight: drawerEl.getBoundingClientRect().height,
      drawerScrollHeight: drawerEl.scrollHeight,
      drawerClientHeight: drawerEl.clientHeight,
      sidebarContentHeight: sidebarContentEl.getBoundingClientRect().height,
      sidebarContentBottom: sidebarContentEl.getBoundingClientRect().bottom,
    }
  })

  expect(Math.round(mobileMetrics.drawerHeight)).toBe(844)
  expect(mobileMetrics.drawerScrollHeight).toBeLessThanOrEqual(
    mobileMetrics.drawerClientHeight,
  )
  expect(mobileMetrics.sidebarContentHeight).toBeGreaterThan(0)
  expect(mobileMetrics.sidebarContentBottom).toBeLessThanOrEqual(844)

  const footerToggleBox = await requireBoundingBox(
    mobileSidebar.getByTestId('sidebar-footer-toggle'),
  )
  expect(footerToggleBox.y + footerToggleBox.height).toBeLessThanOrEqual(844)

  await page.keyboard.press('Escape')
  await expect(mobileSidebar).toBeHidden()

  // Between sm (640px) and md (768px), mobile sidebar still honors w-(--sidebar-width) (288px)
  await page.setViewportSize({ width: 680, height: 844 })
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click()
  await waitForDrawerSettled(mobileSidebar)
  await expect
    .poll(async () =>
      Math.round((await requireBoundingBox(mobileSidebar)).width),
    )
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
