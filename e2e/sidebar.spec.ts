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
  const sidebarInner = page.locator('[data-slot="sidebar-inner"]').first()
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

  // Insert AppSidebar's SidebarSeparator and a cloned second labeled SidebarGroup directly
  // after group 1 so Chromium exercises the real compiled Tailwind rules for SidebarGroup,
  // SidebarGroupLabel, and SidebarSeparator together across expanded and icon-collapsed states.
  await sidebarContent.evaluate((contentEl) => {
    const first = contentEl.querySelector('[data-slot="sidebar-group"]')
    if (!first) {
      throw new Error('Expected initial sidebar group')
    }
    const separator = contentEl.ownerDocument.createElement('div')
    separator.setAttribute('role', 'separator')
    separator.setAttribute('aria-orientation', 'horizontal')
    separator.setAttribute('data-orientation', 'horizontal')
    separator.setAttribute('data-slot', 'sidebar-separator')
    separator.setAttribute('data-sidebar', 'separator')
    separator.setAttribute('data-sidebar-group-separator', '')
    separator.setAttribute('data-testid', 'e2e-sidebar-group-separator')
    separator.className =
      'shrink-0 data-horizontal:h-px data-vertical:w-px data-vertical:self-stretch mx-2 data-horizontal:w-auto bg-sidebar-border hidden group-data-[collapsible=icon]:block'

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

    first.after(separator, secondEl)
  })

  const groupSeparator = page.getByTestId('e2e-sidebar-group-separator')
  const secondGroupLabel = page.getByTestId('e2e-second-sidebar-group-label')
  const secondGroupFirstItem = page.getByTestId('e2e-second-group-first-item')
  await expect(secondGroupLabel).toHaveText('Analytics')
  await expect(groupSeparator).toBeHidden()

  // Collapse the sidebar into icon mode
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  await expect(sidebar).toHaveAttribute('data-collapsible', 'icon')

  await expect
    .poll(async () => (await requireBoundingBox(sidebarContainer)).width)
    .toBeLessThan(80)

  // Wait for both SidebarGroupLabel collapse transitions to reach 0px height, opacity 0, and hidden visibility
  for (const label of [firstGroupLabel, secondGroupLabel]) {
    await expect
      .poll(() =>
        label.evaluate((el) => {
          const style = el.ownerDocument.defaultView?.getComputedStyle(el)
          return {
            height: el.getBoundingClientRect().height,
            opacity: style?.opacity ?? '',
            visibility: style?.visibility ?? '',
          }
        }),
      )
      .toEqual({ height: 0, opacity: '0', visibility: 'hidden' })
  }

  // Verify computed styles on both collapsed labels: non-interactive, invisible, zero negative margin, clipped
  for (const label of [firstGroupLabel, secondGroupLabel]) {
    const styles = await label.evaluate((el) => {
      const style = el.ownerDocument.defaultView?.getComputedStyle(el)
      return {
        pointerEvents: style?.pointerEvents,
        visibility: style?.visibility,
        marginTop: style?.marginTop,
        overflowY: style?.overflowY,
        opacity: style?.opacity,
        height: el.getBoundingClientRect().height,
      }
    })
    expect(styles.pointerEvents).toBe('none')
    expect(styles.visibility).toBe('hidden')
    expect(styles.marginTop).toBe('0px')
    expect(styles.overflowY).toBe('hidden')
    expect(styles.opacity).toBe('0')
    expect(styles.height).toBe(0)
  }

  // Verify SidebarSeparator is visible, 1px tall, centered inside the icon rail without horizontal overflow
  await expect(groupSeparator).toBeVisible()
  const sidebarInnerBox = await requireBoundingBox(sidebarInner)
  const separatorBox = await requireBoundingBox(groupSeparator)
  expect(separatorBox.height).toBeGreaterThanOrEqual(0.5)
  expect(separatorBox.height).toBeLessThanOrEqual(2)
  expect(separatorBox.x).toBeGreaterThanOrEqual(sidebarInnerBox.x + 7)
  expect(separatorBox.x + separatorBox.width).toBeLessThanOrEqual(
    sidebarInnerBox.x + sidebarInnerBox.width - 7,
  )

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

  // Separator spans sidebar-inner width minus mx-2 (16px) with zero horizontal overflow
  // and sits symmetrically (~8px above and below) between groups.
  expect(separatorBox.width).toBeLessThan(sidebarInnerBox.width)
  expect(
    Math.abs(separatorBox.width - (sidebarInnerBox.width - 16)),
  ).toBeLessThanOrEqual(1)
  const gapAboveSeparator =
    separatorBox.y - (lastGroup1ItemBox.y + lastGroup1ItemBox.height)
  const gapBelowSeparator =
    secondGroupFirstItemBox.y - (separatorBox.y + separatorBox.height)
  expect(gapAboveSeparator).toBeGreaterThanOrEqual(7)
  expect(gapAboveSeparator).toBeLessThanOrEqual(9)
  expect(gapBelowSeparator).toBeGreaterThanOrEqual(7)
  expect(gapBelowSeparator).toBeLessThanOrEqual(9)

  // Zero vertical overlap between collapsed group labels, separator, and preceding clickable items
  expect(firstLabelRect.top).toBeGreaterThanOrEqual(
    headerBrandBox.y + headerBrandBox.height - 0.5,
  )
  expect(separatorBox.y).toBeGreaterThanOrEqual(
    lastGroup1ItemBox.y + lastGroup1ItemBox.height - 0.5,
  )
  expect(secondLabelRect.top).toBeGreaterThanOrEqual(
    separatorBox.y + separatorBox.height - 0.5,
  )

  // Hit-testing at both the center and bottom quarter of group 1's last nav item
  // (and the header brand link) must resolve to the button itself, never a group label or separator.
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
      expect(result.hitSlot).not.toBe('sidebar-separator')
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

  // Expanding the sidebar restores SidebarGroupLabel and hides the collapsed-only separator
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  await expect(groupSeparator).toBeHidden()
  await expect
    .poll(() =>
      firstGroupLabel.evaluate((el) => ({
        height: Math.round(el.getBoundingClientRect().height),
        opacity: el.ownerDocument.defaultView?.getComputedStyle(el).opacity,
        visibility:
          el.ownerDocument.defaultView?.getComputedStyle(el).visibility,
        pointerEvents:
          el.ownerDocument.defaultView?.getComputedStyle(el).pointerEvents,
      })),
    )
    .toEqual({
      height: 32,
      opacity: '1',
      visibility: 'visible',
      pointerEvents: 'auto',
    })
})
