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

test('renders compact sidebar footer row, vertical icon-collapsed stack, offcanvas header trigger fallback, and mobile drawer footer cleanly', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/design-system')
  await expect(
    page.getByRole('heading', { name: 'Foundations & Visual Tokens' }),
  ).toBeVisible()

  const sidebar = page.locator('[data-slot="sidebar"]').first()
  const sidebarInner = page.locator('[data-slot="sidebar-inner"]').first()
  const sidebarContent = page.locator('[data-slot="sidebar-content"]').first()
  const headerTrigger = page.getByTestId('floating-sidebar-trigger')
  const profileTrigger = page.getByTestId('nav-user-trigger')
  const settingsButton = page.getByTestId('sidebar-footer-settings')
  const footerToggle = page.getByTestId('sidebar-footer-toggle')

  // Desktop expanded: empty top bar and floating trigger are absent, Settings is in footer (not duplicated in content)
  await expect(page.getByTestId('app-shell-header')).toHaveCount(0)
  await expect(headerTrigger).toHaveCount(0)
  await expect(
    sidebarContent.getByRole('link', { name: 'Settings' }),
  ).toHaveCount(0)
  await expect(profileTrigger).toContainText('Alex Morgan')
  await expect(profileTrigger).not.toContainText('alex@example.com')

  const expandedInnerBox = await requireBoundingBox(sidebarInner)
  const expandedProfileBox = await requireBoundingBox(profileTrigger)
  const expandedSettingsBox = await requireBoundingBox(settingsButton)
  const expandedToggleBox = await requireBoundingBox(footerToggle)

  // Single compact horizontal row: [Profile (flex-1)] [Settings (32x32)] [Toggle (32x32)]
  expect(expandedProfileBox.x + expandedProfileBox.width).toBeLessThanOrEqual(
    expandedSettingsBox.x,
  )
  expect(expandedSettingsBox.x + expandedSettingsBox.width).toBeLessThanOrEqual(
    expandedToggleBox.x,
  )
  expect(expandedToggleBox.x + expandedToggleBox.width).toBeLessThanOrEqual(
    expandedInnerBox.x + expandedInnerBox.width,
  )
  expect(Math.abs(expandedProfileBox.y - expandedSettingsBox.y)).toBeLessThan(2)
  expect(Math.abs(expandedSettingsBox.y - expandedToggleBox.y)).toBeLessThan(2)
  expect(Math.round(expandedProfileBox.height)).toBe(32)
  expect(Math.round(expandedSettingsBox.width)).toBe(32)
  expect(Math.round(expandedSettingsBox.height)).toBe(32)
  expect(Math.round(expandedToggleBox.width)).toBe(32)
  expect(Math.round(expandedToggleBox.height)).toBe(32)
  expect(expandedProfileBox.width).toBeGreaterThan(100)

  // Collapse via footer toggle -> icon-rail vertical stack: Settings -> Toggle -> Profile
  await footerToggle.click()
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  await expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
  await expect(headerTrigger).toHaveCount(0)

  const collapsedInnerBox = await requireBoundingBox(sidebarInner)
  const collapsedHomeBox = await requireBoundingBox(
    sidebarContent.getByRole('link', { name: 'Home' }),
  )
  const collapsedSettingsBox = await requireBoundingBox(settingsButton)
  const collapsedToggleBox = await requireBoundingBox(footerToggle)
  const collapsedProfileBox = await requireBoundingBox(profileTrigger)

  expect(collapsedSettingsBox.y + collapsedSettingsBox.height).toBeLessThan(
    collapsedToggleBox.y,
  )
  expect(collapsedToggleBox.y + collapsedToggleBox.height).toBeLessThan(
    collapsedProfileBox.y,
  )
  for (const box of [
    collapsedSettingsBox,
    collapsedToggleBox,
    collapsedProfileBox,
  ]) {
    expect(Math.round(box.width)).toBe(32)
    expect(Math.round(box.height)).toBe(32)
    expect(Math.abs(box.x - collapsedHomeBox.x)).toBeLessThanOrEqual(1)
    expect(box.x).toBeGreaterThanOrEqual(collapsedInnerBox.x)
    expect(box.x + box.width).toBeLessThanOrEqual(
      collapsedInnerBox.x + collapsedInnerBox.width,
    )
  }

  // Re-expand via keyboard on footer toggle and verify focus stays on footer toggle in icon mode
  await footerToggle.focus()
  await expect(footerToggle).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  await expect(footerToggle).toBeFocused()

  // Offcanvas mode: keyboard collapse transfers focus to header trigger, and keyboard expand returns focus to footer toggle
  const sidebarContainer = page
    .locator('[data-slot="sidebar-container"]')
    .first()
  await page.getByTestId('sidebar-collapsible-offcanvas').click()
  await expect(headerTrigger).toHaveCount(0)

  await footerToggle.focus()
  await expect(footerToggle).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  await expect(sidebar).toHaveAttribute('data-collapsible', 'offcanvas')
  await expect(sidebarContainer).toHaveAttribute('inert', '')
  await expect(sidebarContainer).toHaveAttribute('aria-hidden', 'true')
  await expect(headerTrigger).toBeVisible()
  await expect(headerTrigger).toBeFocused()
  await expect
    .poll(async () => (await requireBoundingBox(sidebarContainer)).x)
    .toBeLessThan(-100)
  await expect
    .poll(() =>
      sidebarContainer.evaluate(
        (el) => el.ownerDocument.defaultView?.getComputedStyle(el).visibility,
      ),
    )
    .toBe('hidden')
  expect((await requireBoundingBox(headerTrigger)).x).toBeGreaterThanOrEqual(0)

  // Even without native `inert` support (older WKWebView/Safari < 15.5), visibility: hidden keeps offcanvas controls out of Shift+Tab
  await sidebarContainer.evaluate((el) => {
    el.removeAttribute('inert')
  })
  await headerTrigger.focus()
  await expect(headerTrigger).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  const focusedInsideSidebar = await sidebarContainer.evaluate((el) => {
    const active = el.ownerDocument.activeElement
    return active !== null && (active === el || el.contains(active))
  })
  expect(focusedInsideSidebar).toBe(false)

  await headerTrigger.focus()
  await expect(headerTrigger).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  await expect(headerTrigger).toHaveCount(0)
  await expect(sidebarContainer).not.toHaveAttribute('inert', '')
  await expect(sidebarContainer).not.toHaveAttribute('aria-hidden', 'true')
  await expect
    .poll(() =>
      sidebarContainer.evaluate(
        (el) => el.ownerDocument.defaultView?.getComputedStyle(el).visibility,
      ),
    )
    .toBe('visible')
  await expect(footerToggle).toBeFocused()
  await expect
    .poll(async () => (await requireBoundingBox(footerToggle)).x)
    .toBeGreaterThanOrEqual(0)

  // Non-toggle mode change (switching icon -> offcanvas while collapsed) does not steal focus onto header trigger
  await page.getByTestId('sidebar-collapsible-icon').click()
  await footerToggle.click()
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  const offcanvasModeButton = page.getByTestId('sidebar-collapsible-offcanvas')
  await offcanvasModeButton.click()
  await expect(headerTrigger).toBeVisible()
  await expect(headerTrigger).not.toBeFocused()
  await headerTrigger.click()
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')

  // Mobile viewport: mobile top bar trigger stays visible and mobile sheet renders horizontal footer row
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByTestId('app-shell-header')).toBeVisible()
  await expect(headerTrigger).toHaveCount(0)
  const mobileHeaderTrigger = page.getByTestId('header-sidebar-trigger')
  await expect(mobileHeaderTrigger).toBeVisible()
  const mobileTriggerBox = await requireBoundingBox(mobileHeaderTrigger)
  expect(mobileTriggerBox.width).toBeGreaterThanOrEqual(40)
  expect(mobileTriggerBox.height).toBeGreaterThanOrEqual(40)
  await mobileHeaderTrigger.click()

  const mobileSheet = page.locator('[data-mobile="true"]')
  await expect(mobileSheet).toBeVisible()
  const mobileProfileBox = await requireBoundingBox(
    mobileSheet.getByTestId('nav-user-trigger'),
  )
  const mobileSettingsBox = await requireBoundingBox(
    mobileSheet.getByTestId('sidebar-footer-settings'),
  )
  const mobileToggleBox = await requireBoundingBox(
    mobileSheet.getByTestId('sidebar-footer-toggle'),
  )
  expect(mobileProfileBox.height).toBeGreaterThanOrEqual(40)
  expect(mobileSettingsBox.height).toBeGreaterThanOrEqual(40)
  expect(mobileToggleBox.height).toBeGreaterThanOrEqual(40)
  expect(mobileProfileBox.x + mobileProfileBox.width).toBeLessThanOrEqual(
    mobileSettingsBox.x,
  )
  expect(mobileSettingsBox.x + mobileSettingsBox.width).toBeLessThanOrEqual(
    mobileToggleBox.x,
  )
  expect(Math.abs(mobileProfileBox.y - mobileSettingsBox.y)).toBeLessThan(2)
  expect(Math.abs(mobileSettingsBox.y - mobileToggleBox.y)).toBeLessThan(2)

  await mobileSheet.getByTestId('sidebar-footer-toggle').click()
  await expect(mobileSheet).toBeHidden()
})

test('submenu items span flush to the right edge of top-level sidebar menu items across variants and mobile', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/design-system')
  await expect(
    page.getByRole('heading', { name: 'Foundations & Visual Tokens' }),
  ).toBeVisible()

  async function assertSubmenuRightEdgeAlignment(container: Locator) {
    const content = container.locator('[data-slot="sidebar-content"]').first()
    const subList = content.locator('[data-slot="sidebar-menu-sub"]').first()

    await expect(subList).toBeVisible()

    const geometry = await content.evaluate((contentEl) => {
      const topButton = contentEl.querySelector(
        '[data-slot="sidebar-menu-button"]',
      )
      const list = contentEl.querySelector('[data-slot="sidebar-menu-sub"]')
      if (!topButton || !list) {
        throw new Error('Expected top-level sidebar button and submenu list')
      }
      const subButtons = list.querySelectorAll(
        '[data-slot="sidebar-menu-sub-button"]',
      )
      const subButtonRights: number[] = []
      for (let index = 0; index < subButtons.length; index += 1) {
        const subButton = subButtons.item(index)
        if (subButton) {
          subButtonRights.push(subButton.getBoundingClientRect().right)
        }
      }
      const topRect = topButton.getBoundingClientRect()
      const listRect = list.getBoundingClientRect()
      return {
        topLeft: topRect.left,
        topRight: topRect.right,
        listLeft: listRect.left,
        listRight: listRect.right,
        subButtonRights,
        scrollWidth: contentEl.scrollWidth,
        clientWidth: contentEl.clientWidth,
      }
    })

    expect(geometry.subButtonRights.length).toBeGreaterThanOrEqual(3)

    // Submenu rail stays indented under the top-level icon (~15px) while its right edge sits flush.
    const leftIndent = geometry.listLeft - geometry.topLeft
    expect(leftIndent).toBeGreaterThanOrEqual(14)
    expect(leftIndent).toBeLessThanOrEqual(16)
    expect(
      Math.abs(geometry.listRight - geometry.topRight),
    ).toBeLessThanOrEqual(0.5)

    for (const subRight of geometry.subButtonRights) {
      expect(Math.abs(subRight - geometry.topRight)).toBeLessThanOrEqual(0.5)
    }

    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth)
  }

  const desktopSidebar = page.locator('[data-slot="sidebar"]').first()
  for (const variant of ['inset', 'floating', 'sidebar'] as const) {
    await page.getByTestId(`sidebar-variant-${variant}`).click()
    await expect(desktopSidebar).toHaveAttribute('data-variant', variant)
    await assertSubmenuRightEdgeAlignment(desktopSidebar)
  }

  // Desktop menu item heights stay compact (32px top-level, 28px submenu)
  const desktopTopButtonBox = await requireBoundingBox(
    desktopSidebar
      .locator(
        '[data-slot="sidebar-content"] [data-slot="sidebar-menu-button"]',
      )
      .first(),
  )
  const desktopSubButtonBox = await requireBoundingBox(
    desktopSidebar
      .locator(
        '[data-slot="sidebar-content"] [data-slot="sidebar-menu-sub-button"]',
      )
      .first(),
  )
  expect(Math.round(desktopTopButtonBox.height)).toBe(32)
  expect(Math.round(desktopSubButtonBox.height)).toBe(28)

  // Mobile sheet drawer
  await page.setViewportSize({ width: 390, height: 844 })
  const headerTrigger = page.getByTestId('header-sidebar-trigger')
  await headerTrigger.click()
  const mobileSheet = page.locator('[data-mobile="true"]')
  await expect(mobileSheet).toBeVisible()
  await expect
    .poll(async () => Math.round((await requireBoundingBox(mobileSheet)).x))
    .toBe(0)
  await assertSubmenuRightEdgeAlignment(mobileSheet)

  // Mobile menu items expand to >= 40px touch target height
  const mobileTopButtonBox = await requireBoundingBox(
    mobileSheet
      .locator(
        '[data-slot="sidebar-content"] [data-slot="sidebar-menu-button"]',
      )
      .first(),
  )
  const mobileSubButtonBox = await requireBoundingBox(
    mobileSheet
      .locator(
        '[data-slot="sidebar-content"] [data-slot="sidebar-menu-sub-button"]',
      )
      .first(),
  )
  expect(mobileTopButtonBox.height).toBeGreaterThanOrEqual(40)
  expect(mobileSubButtonBox.height).toBeGreaterThanOrEqual(40)

  // Clicking a submenu link closes the mobile drawer and navigates
  await mobileSheet
    .getByTestId('sidebar-sub-item-design-system-components')
    .click()
  await expect(mobileSheet).toBeHidden()
  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()
})

test('renders command palette search trigger in sidebar by default, collapses cleanly in icon mode, and switches placement in Settings -> UI', async ({
  page,
}) => {
  const primaryModifier = process.platform === 'darwin' ? 'Meta' : 'Control'
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()

  const sidebar = page.locator('[data-slot="sidebar"]').first()
  const sidebarHeader = page.getByTestId('app-sidebar-header')
  const sidebarSearch = page.getByTestId('sidebar-command-palette-button')
  const sidebarContent = page.locator('[data-slot="sidebar-content"]').first()

  // Expanded sidebar: empty top bar is omitted, search button sits between SidebarHeader and SidebarContent with label + shortcut
  await expect(page.getByTestId('app-shell-header')).toHaveCount(0)
  await expect(sidebarSearch).toBeVisible()
  await expect(sidebarSearch).toContainText('Search')
  await expect(sidebarSearch.locator('kbd')).toBeVisible()
  await expect(page.getByTestId('header-command-palette-button')).toHaveCount(0)

  const headerBox = await requireBoundingBox(sidebarHeader)
  const searchBox = await requireBoundingBox(sidebarSearch)
  const contentBox = await requireBoundingBox(sidebarContent)
  expect(searchBox.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height)
  expect(searchBox.y + searchBox.height).toBeLessThanOrEqual(contentBox.y + 1)

  // Clicking sidebar search opens CommandPalette
  await sidebarSearch.click()
  await expect(page.getByTestId('command-palette')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('command-palette')).toBeHidden()

  // Icon-collapsed mode: search button collapses to a 32x32 square icon button with tooltip showing label + shortcut
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  await expect
    .poll(async () =>
      Math.round((await requireBoundingBox(sidebarSearch)).width),
    )
    .toBe(32)
  const collapsedSearchBox = await requireBoundingBox(sidebarSearch)
  expect(Math.round(collapsedSearchBox.height)).toBe(32)

  await sidebarSearch.hover()
  const searchTooltip = page.locator('[data-slot="tooltip-content"]', {
    hasText: 'Search',
  })
  await expect(searchTooltip).toBeVisible()
  await expect(searchTooltip.locator('kbd')).toBeVisible()

  // Re-expand sidebar and switch placement in Settings -> UI to Top bar
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')

  const placementSelect = page.getByRole('combobox', {
    name: 'Command palette button',
  })
  await expect(placementSelect).toContainText('Sidebar')
  await placementSelect.click()
  await page.getByRole('option', { name: 'Top bar' }).click()

  await expect(sidebarSearch).toHaveCount(0)
  await expect(page.getByTestId('app-shell-header')).toBeVisible()
  await expect(page.getByTestId('header-command-palette-button')).toBeVisible()

  // Switch to Hidden and verify top bar disappears, persistence across reload, and Cmd/Ctrl+K still works
  await placementSelect.click()
  await page.getByRole('option', { name: 'Hidden' }).click()
  await expect(sidebarSearch).toHaveCount(0)
  await expect(page.getByTestId('app-shell-header')).toHaveCount(0)
  await expect(page.getByTestId('header-command-palette-button')).toHaveCount(0)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(
    page.getByRole('combobox', { name: 'Command palette button' }),
  ).toContainText('Hidden')
  await expect(sidebarSearch).toHaveCount(0)
  await expect(page.getByTestId('app-shell-header')).toHaveCount(0)
  await expect(page.getByTestId('header-command-palette-button')).toHaveCount(0)

  await page.keyboard.press(`${primaryModifier}+k`)
  await expect(page.getByTestId('command-palette')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('command-palette')).toBeHidden()

  // Reset to default restores Sidebar placement and omits empty top bar
  await page.getByTestId('settings-reset-sidebar-style').click()
  await expect(sidebarSearch).toBeVisible()
  await expect(page.getByTestId('app-shell-header')).toHaveCount(0)
  await expect(
    page.getByRole('combobox', { name: 'Command palette button' }),
  ).toContainText('Sidebar')
})
