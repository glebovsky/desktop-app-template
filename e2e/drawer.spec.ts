import { expect, type Locator, test } from '@playwright/test'

async function requireBoundingBox(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) {
    throw new Error('Expected element to have a bounding box')
  }
  return box
}

test('keeps snap-point drawer focus stops onscreen, respects reduced motion, and discards unconfirmed edits on Cancel', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/design-system/components')

  const trigger = page.getByRole('button', { name: 'Swipe Drawer' })
  await trigger.click()

  const drawer = page.getByTestId('gallery-swipe-drawer')
  await expect(drawer).toBeVisible()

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

  // Confirm "Next idle slot", reopen, pick "Nightly archive", then Cancel -> should revert
  await drawer.getByRole('radio', { name: /Next idle slot/i }).click()
  await confirmButton.click()
  await expect(drawer).not.toBeVisible()

  await trigger.click()
  await expect(drawer).toBeVisible()
  await expect(
    drawer.getByRole('radio', { name: /Next idle slot/i }),
  ).toBeChecked()
  await drawer.getByRole('radio', { name: /Nightly archive/i }).click()
  await cancelButton.click()
  await expect(drawer).not.toBeVisible()

  await trigger.click()
  await expect(drawer).toBeVisible()
  await expect(
    drawer.getByRole('radio', { name: /Next idle slot/i }),
  ).toBeChecked()
})

test('keeps drawer footer reachable on short 320x256 viewports', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 256 })
  await page.goto('/design-system/components')

  await page.getByRole('button', { name: 'Swipe Drawer' }).click()
  const drawer = page.getByTestId('gallery-swipe-drawer')
  await expect(drawer).toBeVisible()

  const cancelButton = drawer.getByRole('button', { name: 'Cancel' })
  await cancelButton.scrollIntoViewIfNeeded()
  const cancelBox = await requireBoundingBox(cancelButton)
  expect(cancelBox.y).toBeGreaterThanOrEqual(0)
  expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(256)

  await cancelButton.click()
  await expect(drawer).not.toBeVisible()
})

test('renders an opaque drawer surface in Glass palette under forced-colors', async ({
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
  await expect(drawer).toBeVisible()

  const bgAlpha = await drawer.evaluate((popupEl) => {
    const win = popupEl.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    const bg = win.getComputedStyle(popupEl).backgroundColor
    const afterBg = win.getComputedStyle(popupEl, '::after').backgroundColor
    const parseAlpha = (color: string) => {
      const rgbaMatch = color.match(
        /rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+(?:\s*,\s*([\d.]+))?\s*\)/,
      )
      if (!rgbaMatch) return 1
      return rgbaMatch[1] === undefined ? 1 : Number(rgbaMatch[1])
    }
    return {
      bg,
      afterBg,
      bgAlpha: parseAlpha(bg),
      afterAlpha: parseAlpha(afterBg),
    }
  })

  expect(bgAlpha.bgAlpha).toBe(1)
  expect(bgAlpha.afterAlpha).toBe(1)
})
