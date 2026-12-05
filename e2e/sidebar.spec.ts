import { expect, type Locator, test } from '@playwright/test'

async function requireBoundingBox(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) {
    throw new Error('Expected element to have a bounding box')
  }
  return box
}

test('collapsed SidebarGroupLabel does not overlap previous nav items or steal hover and clicks in icon mode', async ({
  page,
}) => {
  const primaryModifier = process.platform === 'darwin' ? 'Meta' : 'Control'
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /^Welcome to .+$/,
  )

  const sidebar = page.locator('[data-slot="sidebar"]').first()
  const sidebarContainer = page
    .locator('[data-slot="sidebar-container"]')
    .first()
  const sidebarContent = page.locator('[data-slot="sidebar-content"]').first()
  const firstGroup = sidebarContent
    .locator('[data-slot="sidebar-group"]')
    .first()
  const firstGroupLabel = firstGroup
    .locator('[data-slot="sidebar-group-label"]')
    .first()

  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  const expandedLabelBox = await requireBoundingBox(firstGroupLabel)
  expect(expandedLabelBox.height).toBeGreaterThanOrEqual(28)

  // Clone the real first SidebarGroup (with its compiled SidebarGroup / SidebarGroupLabel classes)
  // directly after group 1 to exercise adjacent labeled primary groups in icon-collapsed mode.
  await sidebarContent.evaluate((contentEl) => {
    const first = contentEl.querySelector('[data-slot="sidebar-group"]')
    if (!first) {
      throw new Error('Expected initial sidebar group')
    }
    const second = first.cloneNode(true)
    if (!('setAttribute' in second) || !('querySelector' in second)) {
      throw new Error('Expected cloned sidebar group element')
    }
    const secondEl = second as typeof first
    secondEl.setAttribute('data-testid', 'e2e-second-sidebar-group')

    const secondLabel = secondEl.querySelector(
      '[data-slot="sidebar-group-label"]',
    )
    if (!secondLabel) {
      throw new Error('Expected cloned sidebar group label')
    }
    secondLabel.textContent = 'Analytics'
    secondLabel.setAttribute('data-testid', 'e2e-second-sidebar-group-label')

    const items = secondEl.querySelectorAll('[data-slot="sidebar-menu-item"]')
    for (let index = 0; index < items.length; index += 1) {
      const item = items.item(index)
      if (!item) continue
      if (index > 0) {
        item.remove()
        continue
      }
      const button = item.querySelector('[data-slot="sidebar-menu-button"]')
      if (button) {
        button.setAttribute('data-testid', 'e2e-second-group-first-item')
        button.removeAttribute('data-active')
      }
    }

    first.after(secondEl)
  })

  const secondGroupLabel = page.getByTestId('e2e-second-sidebar-group-label')
  const secondGroupFirstItem = page.getByTestId('e2e-second-group-first-item')
  await expect(secondGroupLabel).toHaveText('Analytics')

  // Collapse the sidebar into icon mode
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  await expect(sidebar).toHaveAttribute('data-collapsible', 'icon')

  await expect
    .poll(async () => (await requireBoundingBox(sidebarContainer)).width)
    .toBeLessThan(80)

  // Wait for both SidebarGroupLabel collapse transitions to reach 0px height and opacity 0
  await expect
    .poll(() =>
      firstGroupLabel.evaluate((el) => {
        const style = el.ownerDocument.defaultView?.getComputedStyle(el)
        return {
          height: el.getBoundingClientRect().height,
          opacity: style?.opacity ?? '',
        }
      }),
    )
    .toEqual({ height: 0, opacity: '0' })

  await expect
    .poll(() =>
      secondGroupLabel.evaluate((el) => {
        const style = el.ownerDocument.defaultView?.getComputedStyle(el)
        return {
          height: el.getBoundingClientRect().height,
          opacity: style?.opacity ?? '',
        }
      }),
    )
    .toEqual({ height: 0, opacity: '0' })

  // Verify computed styles on both collapsed labels: non-interactive, zero negative margin, clipped
  for (const label of [firstGroupLabel, secondGroupLabel]) {
    const styles = await label.evaluate((el) => {
      const style = el.ownerDocument.defaultView?.getComputedStyle(el)
      return {
        pointerEvents: style?.pointerEvents,
        marginTop: style?.marginTop,
        overflowY: style?.overflowY,
        opacity: style?.opacity,
        height: el.getBoundingClientRect().height,
      }
    })
    expect(styles.pointerEvents).toBe('none')
    expect(styles.marginTop).toBe('0px')
    expect(styles.overflowY).toBe('hidden')
    expect(styles.opacity).toBe('0')
    expect(styles.height).toBe(0)
  }

  const headerBrandLink = page
    .getByTestId('app-sidebar-header')
    .locator('[data-slot="sidebar-menu-button"]')
    .first()
  const lastGroup1Item = page.getByTestId(
    'sidebar-group-flyout-trigger-design-system',
  )

  const headerBrandBox = await requireBoundingBox(headerBrandLink)
  const firstLabelRect = await firstGroupLabel.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { top: r.top, bottom: r.bottom, height: r.height }
  })
  const lastGroup1ItemBox = await requireBoundingBox(lastGroup1Item)
  const secondLabelRect = await secondGroupLabel.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { top: r.top, bottom: r.bottom, height: r.height }
  })
  const secondGroupFirstItemBox = await requireBoundingBox(secondGroupFirstItem)

  // Zero vertical overlap between collapsed group labels and preceding clickable items
  expect(firstLabelRect.top).toBeGreaterThanOrEqual(
    headerBrandBox.y + headerBrandBox.height - 0.5,
  )
  expect(secondLabelRect.top).toBeGreaterThanOrEqual(
    lastGroup1ItemBox.y + lastGroup1ItemBox.height - 0.5,
  )

  // Balanced spacing between icon groups (no overlap and no oversized blank gap)
  const interGroupGap =
    secondGroupFirstItemBox.y - (lastGroup1ItemBox.y + lastGroup1ItemBox.height)
  expect(interGroupGap).toBeGreaterThanOrEqual(8)
  expect(interGroupGap).toBeLessThanOrEqual(24)

  // Hit-testing at both the center and bottom quarter of group 1's last nav item
  // (and the header brand link) must resolve to the button itself, never a group label.
  for (const target of [headerBrandLink, lastGroup1Item]) {
    const hitCheck = await target.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      const points = [
        { x: rect.left + rect.width / 2, y: rect.top + rect.height * 0.5 },
        { x: rect.left + rect.width / 2, y: rect.top + rect.height * 0.75 },
        { x: rect.left + rect.width / 2, y: rect.bottom - 4 },
      ]
      return points.map((pt) => {
        const hit = el.ownerDocument.elementFromPoint(pt.x, pt.y)
        return {
          withinTarget: hit !== null && (hit === el || el.contains(hit)),
          hitSlot: hit?.getAttribute('data-slot') ?? null,
        }
      })
    })
    for (const result of hitCheck) {
      expect(result.withinTarget).toBe(true)
      expect(result.hitSlot).not.toBe('sidebar-group-label')
    }
  }

  // Hovering and clicking the bottom quarter of group 1's last nav icon works reliably
  const bottomQuarterPosition = {
    x: Math.floor(lastGroup1ItemBox.width / 2),
    y: Math.floor(lastGroup1ItemBox.height * 0.8),
  }

  await lastGroup1Item.hover({ position: bottomQuarterPosition })
  await expect(
    page.locator('[data-slot="tooltip-content"]', { hasText: 'Design System' }),
  ).toBeVisible()

  await lastGroup1Item.click({ position: bottomQuarterPosition })
  const flyout = page.getByTestId('sidebar-group-flyout-design-system')
  await expect(flyout).toBeVisible()
  await flyout.getByRole('menuitem', { name: 'Components' }).click()
  await expect(page).toHaveURL(/\/design-system\/components$/)
  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  // Expanding the sidebar restores SidebarGroupLabel cleanly
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  await expect
    .poll(() =>
      firstGroupLabel.evaluate((el) => ({
        height: Math.round(el.getBoundingClientRect().height),
        opacity: el.ownerDocument.defaultView?.getComputedStyle(el).opacity,
        pointerEvents:
          el.ownerDocument.defaultView?.getComputedStyle(el).pointerEvents,
      })),
    )
    .toEqual({ height: 32, opacity: '1', pointerEvents: 'auto' })
})
