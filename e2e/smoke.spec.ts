import { expect, type Locator, test } from '@playwright/test'

async function requireBoundingBox(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) {
    throw new Error('Expected element to have a bounding box')
  }
  return box
}

async function readScrollMetrics(main: Locator) {
  return main.evaluate((mainEl) => {
    const doc = mainEl.ownerDocument
    const win = doc.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    return {
      innerHeight: win.innerHeight,
      innerWidth: win.innerWidth,
      docScrollHeight: doc.documentElement.scrollHeight,
      docScrollWidth: doc.documentElement.scrollWidth,
      windowScrollY: win.scrollY,
      htmlOverscroll: win.getComputedStyle(doc.documentElement)
        .overscrollBehavior,
      bodyOverscroll: win.getComputedStyle(doc.body).overscrollBehavior,
      mainOverscroll: win.getComputedStyle(mainEl).overscrollBehavior,
      mainScrollHeight: mainEl.scrollHeight,
      mainClientHeight: mainEl.clientHeight,
      mainScrollTop: mainEl.scrollTop,
    }
  })
}

/**
 * Reads the resolved scrollbar thumb and track colors of `target`: from the
 * computed `scrollbar-color` pair in Firefox (`usesStandardScrollbars`), and
 * from the `::-webkit-scrollbar-*` pseudo-elements in Chromium and WebKit.
 */
async function readScrollbarColors(
  target: Locator,
  usesStandardScrollbars: boolean,
): Promise<{ thumb: string; track: string }> {
  return target.evaluate((el, standard) => {
    const win = el.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    if (standard) {
      // Computed value is `<thumb> <track>`: split on the space between the
      // two colors, not on the spaces inside `oklch(...)` / `rgba(...)`.
      const [thumb, track] = win
        .getComputedStyle(el)
        .scrollbarColor.split(/\s+(?![^(]*\))/)
      return { thumb, track }
    }
    return {
      thumb: win.getComputedStyle(el, '::-webkit-scrollbar-thumb')
        .backgroundColor,
      track: win.getComputedStyle(el, '::-webkit-scrollbar-track')
        .backgroundColor,
    }
  }, usesStandardScrollbars)
}

/**
 * Lists the `scrollbar-width` values declared by the style rules that apply to
 * `target`, skipping `@supports` and `@media` blocks whose condition is false.
 *
 * Headless Playwright Firefox registers an agent sheet with
 * `* { scrollbar-width: none !important }`, so the computed value is `none`
 * for every element there and only the declared value shows what the app's
 * CSS asks for.
 */
async function readDeclaredScrollbarWidths(target: Locator): Promise<string[]> {
  return target.evaluate((el) => {
    const win = el.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    const widths: string[] = []
    const pending = [...el.ownerDocument.styleSheets].map(
      (sheet) => sheet.cssRules,
    )
    for (let rules = pending.shift(); rules; rules = pending.shift()) {
      for (const rule of rules) {
        if (rule instanceof win.CSSStyleRule) {
          if (rule.style.scrollbarWidth && el.matches(rule.selectorText)) {
            widths.push(rule.style.scrollbarWidth)
          }
        } else if (rule instanceof win.CSSSupportsRule) {
          if (win.CSS.supports(rule.conditionText)) {
            pending.push(rule.cssRules)
          }
        } else if (rule instanceof win.CSSMediaRule) {
          if (win.matchMedia(rule.conditionText).matches) {
            pending.push(rule.cssRules)
          }
        } else if (rule instanceof win.CSSGroupingRule) {
          pending.push(rule.cssRules)
        }
      }
    }
    return widths
  })
}

test('boots, navigates Design System & Settings, switches theme & palette, opens Command Palette, and toggles sidebar', async ({
  page,
}) => {
  await page.goto('/')

  const homeHeading = page.getByRole('heading', { level: 1 })
  await expect(homeHeading).toBeVisible()
  await expect(homeHeading).toHaveText(/^Welcome to .+$/)

  const sidebar = page.locator('[data-slot="sidebar"]').first()

  // Navigate to Design System -> Foundations
  await sidebar.getByRole('link', { name: 'Foundations' }).click()
  await expect(page).toHaveURL(/\/design-system\/?$/)
  await expect(
    page.getByRole('heading', { name: 'Foundations & Visual Tokens' }),
  ).toBeVisible()

  // Navigate to Design System -> Components Gallery
  await sidebar.getByRole('link', { name: 'Components' }).click()
  await expect(page).toHaveURL(/\/design-system\/components$/)
  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()
  await expect(page.getByTestId('gallery-card-activity')).toBeVisible()
  await expect(page.getByTestId('gallery-card-navigation')).toBeVisible()

  // Navigate to Design System -> Typography
  await sidebar.getByRole('link', { name: 'Typography' }).click()
  await expect(page).toHaveURL(/\/design-system\/typography$/)
  await expect(page.getByTestId('design-system-typography')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Typography & Prose' }),
  ).toBeVisible()

  // Switch palette & mode live from the Design System preview bar
  await page.getByRole('combobox', { name: 'Color palette' }).click()
  await page.getByRole('option', { name: 'Dusk' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'dusk')
  await page.getByRole('button', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)

  // Navigate to Settings via sidebar link
  await sidebar.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()

  // Switch color palette to Forest via Settings Select
  await page.getByRole('combobox', { name: 'Color theme' }).click()
  await page.getByRole('option', { name: 'Forest' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'forest')

  // Open Command Palette via Cmd/Ctrl+K and navigate back Home
  const primaryModifier = process.platform === 'darwin' ? 'Meta' : 'Control'
  await page.keyboard.press(`${primaryModifier}+k`)
  const paletteDialog = page.getByTestId('command-palette')
  await expect(paletteDialog).toBeVisible()
  await page.getByLabel('Search commands').fill('Go to Home')
  await page.keyboard.press('Enter')
  await expect(paletteDialog).toBeHidden()
  await expect(page).toHaveURL(/\/$/)

  // Toggle sidebar via Cmd/Ctrl+B
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')

  // Unknown top-level and nested routes render NotFoundPage with Not Found title, no empty top bar, and no active sidebar item
  for (const unknownPath of ['/does-not-exist', '/settings/does-not-exist']) {
    await page.goto(unknownPath)
    await expect(page.getByTestId('not-found-page')).toBeVisible()
    await expect(page.getByText('Page not found')).toBeVisible()
    await expect(page.getByTestId('app-shell-header')).toHaveCount(0)
    await expect(page).toHaveTitle(/^Not Found — /)
    await expect(
      page.locator(
        '[data-sidebar="menu-button"][data-active], [data-sidebar="menu-sub-button"][data-active]',
      ),
    ).toHaveCount(0)
  }
})

test('keeps inset frame pinned while scrolling main on desktop and mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/design-system/components')
  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  const inset = page.locator('[data-slot="sidebar-inset"]')
  const main = page.getByRole('main')
  const previewBar = page.getByTestId('theme-preview-bar')

  // Default shell omits empty top bar; single <main> landmark and zero document overflow on desktop
  await expect(page.getByTestId('app-shell-header')).toHaveCount(0)
  await expect(main).toHaveCount(1)
  const initialDesktopMetrics = await readScrollMetrics(main)

  expect(initialDesktopMetrics.docScrollHeight).toBeLessThanOrEqual(
    initialDesktopMetrics.innerHeight,
  )
  expect(initialDesktopMetrics.docScrollWidth).toBeLessThanOrEqual(
    initialDesktopMetrics.innerWidth,
  )
  expect(initialDesktopMetrics.windowScrollY).toBe(0)
  expect(initialDesktopMetrics.htmlOverscroll).toBe('none')
  expect(initialDesktopMetrics.bodyOverscroll).toBe('none')
  expect(initialDesktopMetrics.mainOverscroll).toBe('none')
  expect(initialDesktopMetrics.mainScrollHeight).toBeGreaterThan(
    initialDesktopMetrics.mainClientHeight,
  )

  const initialInsetBox = await requireBoundingBox(inset)

  // Inset frame fits inside the viewport with top & bottom margins intact
  expect(initialInsetBox.y).toBeGreaterThan(0)
  expect(initialInsetBox.y + initialInsetBox.height).toBeLessThan(
    initialDesktopMetrics.innerHeight,
  )

  // Scroll <main> via real wheel input
  const mainBox = await requireBoundingBox(main)
  await page.mouse.move(
    mainBox.x + mainBox.width / 2,
    mainBox.y + mainBox.height / 2,
  )
  await page.mouse.wheel(0, 600)

  await expect
    .poll(() => main.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)

  const scrolledDesktopMetrics = await readScrollMetrics(main)
  expect(scrolledDesktopMetrics.windowScrollY).toBe(0)
  expect(scrolledDesktopMetrics.docScrollHeight).toBeLessThanOrEqual(
    scrolledDesktopMetrics.innerHeight,
  )

  // Inset frame stays pinned at exact initial coordinates
  expect(await requireBoundingBox(inset)).toEqual(initialInsetBox)

  // Sticky ThemePreviewBar stays pinned right below the top of <main> (top-2 = 8px)
  const stuckPreviewBarBox = await requireBoundingBox(previewBar)
  const expectedStickyTop = mainBox.y + 8
  expect(
    Math.abs(stuckPreviewBarBox.y - expectedStickyTop),
  ).toBeLessThanOrEqual(2)

  // Focusing an off-screen control scrolls <main>, not window, and keeps inset pinned
  await main.evaluate((el) => {
    el.scrollTop = 0
  })
  await expect.poll(() => main.evaluate((el) => el.scrollTop)).toBe(0)
  await page.getByRole('button', { name: 'Destructive' }).focus()
  await expect
    .poll(() => main.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
  expect((await readScrollMetrics(main)).windowScrollY).toBe(0)
  expect(await requireBoundingBox(inset)).toEqual(initialInsetBox)

  // Modals open cleanly while scrolled without shifting window or inset
  await page.getByRole('button', { name: 'Create Snapshot' }).click()
  await expect(page.getByText('Create local snapshot?')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByText('Create local snapshot?')).toBeHidden()
  expect((await readScrollMetrics(main)).windowScrollY).toBe(0)
  expect(await requireBoundingBox(inset)).toEqual(initialInsetBox)

  // Navigating to Foundations resets <main> scrollTop to 0 and keeps sticky bar working
  await page
    .locator('[data-slot="sidebar"]')
    .first()
    .getByRole('link', { name: 'Foundations' })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Foundations & Visual Tokens' }),
  ).toBeVisible()
  await expect.poll(() => main.evaluate((el) => el.scrollTop)).toBe(0)

  await main.evaluate((el) => {
    el.scrollTop = 500
  })
  const foundationsMetrics = await readScrollMetrics(main)
  expect(foundationsMetrics.mainScrollTop).toBeGreaterThan(0)
  expect(foundationsMetrics.windowScrollY).toBe(0)
  expect(await requireBoundingBox(inset)).toEqual(initialInsetBox)
  const foundationsPreviewBox = await requireBoundingBox(previewBar)
  expect(
    Math.abs(foundationsPreviewBox.y - expectedStickyTop),
  ).toBeLessThanOrEqual(2)

  // Collapsing the sidebar keeps the inset frame bounded inside the viewport
  const primaryModifier = process.platform === 'darwin' ? 'Meta' : 'Control'
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(page.locator('[data-slot="sidebar"]').first()).toHaveAttribute(
    'data-state',
    'collapsed',
  )
  const collapsedInsetBox = await requireBoundingBox(inset)
  expect(collapsedInsetBox.y).toBe(initialInsetBox.y)
  expect(collapsedInsetBox.height).toBe(initialInsetBox.height)

  // Mobile viewport: solid top bar keeps trigger pinned above scrollable content with no double scrollbars
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/design-system/components')
  const mobileHeading = page.getByRole('heading', {
    name: 'Composed App Preview',
  })
  await expect(mobileHeading).toBeVisible()
  const mobileHeader = page.getByTestId('app-shell-header')
  await expect(mobileHeader).toBeVisible()
  await expect(page.getByTestId('floating-sidebar-trigger')).toHaveCount(0)
  await expect(mobileHeader.getByTestId('mobile-header-title')).toHaveText(
    'Design System / Components',
  )

  const mobileTrigger = mobileHeader.getByTestId('header-sidebar-trigger')
  const mobileHeaderBox = await requireBoundingBox(mobileHeader)
  const mobileInitialTriggerBox = await requireBoundingBox(mobileTrigger)
  const mobileHeadingBox = await requireBoundingBox(mobileHeading)
  const mobileInitialPreviewBarBox = await requireBoundingBox(previewBar)
  await expect(previewBar).toHaveCSS('position', 'static')
  expect(mobileInitialTriggerBox.width).toBeGreaterThanOrEqual(40)
  expect(mobileInitialTriggerBox.height).toBeGreaterThanOrEqual(40)
  expect(mobileHeadingBox.y).toBeGreaterThanOrEqual(
    mobileHeaderBox.y + mobileHeaderBox.height,
  )

  await main.evaluate((el) => {
    el.scrollTop = 600
  })
  const mobileScrolledMetrics = await readScrollMetrics(main)
  expect(mobileScrolledMetrics.mainScrollTop).toBeGreaterThan(0)
  expect(mobileScrolledMetrics.windowScrollY).toBe(0)
  expect(mobileScrolledMetrics.docScrollHeight).toBeLessThanOrEqual(
    mobileScrolledMetrics.innerHeight,
  )
  expect(mobileScrolledMetrics.docScrollWidth).toBeLessThanOrEqual(
    mobileScrolledMetrics.innerWidth,
  )
  expect(await main.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
  const mobileMainBox = await requireBoundingBox(main)
  expect(mobileMainBox.y).toBeGreaterThanOrEqual(
    mobileHeaderBox.y + mobileHeaderBox.height - 1,
  )
  expect(await requireBoundingBox(mobileTrigger)).toEqual(
    mobileInitialTriggerBox,
  )
  // PageToolbar scrolls with <main> on mobile instead of staying sticky
  const mobileScrolledPreviewBarBox = await requireBoundingBox(previewBar)
  expect(mobileScrolledPreviewBarBox.y).toBeLessThan(
    mobileInitialPreviewBarBox.y - 300,
  )

  // Mobile sidebar sheet opens without creating document overflow and closes on route navigation
  await mobileTrigger.click()
  const mobileSheet = page.locator('[data-mobile="true"]')
  await expect(mobileSheet).toBeVisible()
  await mobileSheet.getByTestId('sidebar-footer-settings').click()
  await expect(mobileSheet).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(mobileHeader.getByTestId('mobile-header-title')).toHaveText(
    'Settings',
  )
  const mobileAfterSheetMetrics = await readScrollMetrics(main)
  expect(mobileAfterSheetMetrics.windowScrollY).toBe(0)
  expect(mobileAfterSheetMetrics.docScrollHeight).toBeLessThanOrEqual(
    mobileAfterSheetMetrics.innerHeight,
  )
})

test('supports icon-rail collapse, collapsed tooltips and flyouts, and live sidebar style switching without overflow', async ({
  page,
}) => {
  const primaryModifier = process.platform === 'darwin' ? 'Meta' : 'Control'
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/design-system')

  await expect(
    page.getByRole('heading', { name: 'Foundations & Visual Tokens' }),
  ).toBeVisible()

  const sidebar = page.locator('[data-slot="sidebar"]').first()
  const sidebarContainer = page
    .locator('[data-slot="sidebar-container"]')
    .first()
  const main = page.getByRole('main')

  // Default template config uses inset + icon rail
  await expect(sidebar).toHaveAttribute('data-variant', 'inset')
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  const expandedBox = await requireBoundingBox(sidebarContainer)
  expect(expandedBox.width).toBeGreaterThanOrEqual(240)

  // Collapse to icon rail via Cmd/Ctrl+B
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  await expect(sidebar).toHaveAttribute('data-collapsible', 'icon')

  await expect
    .poll(async () => (await requireBoundingBox(sidebarContainer)).width)
    .toBeLessThan(80)
  const iconRailBox = await requireBoundingBox(sidebarContainer)
  expect(iconRailBox.x).toBeGreaterThanOrEqual(0)
  expect(iconRailBox.width).toBeGreaterThanOrEqual(48)

  // Hovering a collapsed icon item shows its tooltip
  const settingsLink = page.getByRole('link', { name: 'Settings' })
  await settingsLink.hover()
  await expect(
    page.locator('[data-slot="tooltip-content"]', { hasText: 'Settings' }),
  ).toBeVisible()

  // Clicking a collapsed sub-navigation group opens its flyout and navigates
  const flyoutTrigger = page.getByTestId(
    'sidebar-group-flyout-trigger-design-system',
  )
  await flyoutTrigger.click()
  const flyout = page.getByTestId('sidebar-group-flyout-design-system')
  await expect(flyout).toBeVisible()
  await flyout.getByRole('menuitem', { name: 'Components' }).click()
  await expect(page).toHaveURL(/\/design-system\/components$/)
  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  // Switch collapse mode to offcanvas while collapsed and verify sidebar moves offscreen
  await page.getByTestId('sidebar-collapsible-offcanvas').click()
  await expect(sidebar).toHaveAttribute('data-collapsible', 'offcanvas')
  await expect
    .poll(async () => (await requireBoundingBox(sidebarContainer)).x)
    .toBeLessThan(-100)

  // Cmd/Ctrl+B expands back in offcanvas mode, then switches back to icon mode
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  await page.getByTestId('sidebar-collapsible-icon').click()
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  await expect(sidebar).toHaveAttribute('data-collapsible', 'icon')

  // Verify zero document overflow and single scrolling <main> across all three variants
  for (const variant of ['sidebar', 'floating', 'inset'] as const) {
    await page.getByTestId(`sidebar-variant-${variant}`).click()
    await expect(sidebar).toHaveAttribute('data-variant', variant)
    await expect(main).toHaveCount(1)

    await main.evaluate((el) => {
      el.scrollTop = 300
    })
    const metrics = await readScrollMetrics(main)
    expect(metrics.windowScrollY).toBe(0)
    expect(metrics.docScrollHeight).toBeLessThanOrEqual(metrics.innerHeight)
    expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.innerWidth)
    expect(metrics.mainScrollTop).toBeGreaterThan(0)
  }

  // Collapsed state persists across page reload
  await page.reload()
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  await expect(sidebar).toHaveAttribute('data-collapsible', 'icon')

  // Settings -> UI controls update the live sidebar, persist across reload, and reset cleanly
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'UI' })).toBeVisible()

  await page.getByRole('combobox', { name: 'Sidebar style' }).click()
  await page.getByRole('option', { name: 'Floating' }).click()
  await expect(sidebar).toHaveAttribute('data-variant', 'floating')

  await page.getByRole('combobox', { name: 'Sidebar collapse' }).click()
  await page.getByRole('option', { name: 'Offcanvas' }).click()
  await expect(sidebar).toHaveAttribute('data-collapsible', 'offcanvas')

  await page.reload()
  await expect(sidebar).toHaveAttribute('data-variant', 'floating')
  await expect(sidebar).toHaveAttribute('data-collapsible', 'offcanvas')

  await page.getByTestId('settings-reset-sidebar-style').click()
  await expect(sidebar).toHaveAttribute('data-variant', 'inset')
  await expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
  await expect(page.getByTestId('settings-reset-sidebar-style')).toBeHidden()
})

test('styles scrollbars globally with transparent borderless tracks, theme-aware tokens, and intact no-scrollbar utility', async ({
  page,
  browserName,
  headless,
}) => {
  // Firefox has no `::-webkit-scrollbar*` pseudo-elements, so it takes the
  // `@supports not selector(::-webkit-scrollbar)` branch of `src/styles.css`
  // (standard `scrollbar-width` / `scrollbar-color`). Chromium and WebKit take
  // the pseudo-element branch.
  const usesStandardScrollbars = browserName === 'firefox'

  // This test switches mode and palette 14 times. Skip the theme view
  // transition for each switch: it is not under test here, and Linux WebKit
  // spends over a second on every one.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/design-system/components')
  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  const main = page.getByRole('main')

  if (usesStandardScrollbars) {
    // Verify Firefox gets a thin scrollbar colored from the tokens
    expect(await readDeclaredScrollbarWidths(main)).toEqual(['thin'])
    if (!headless) {
      expect(
        await main.evaluate(
          (el) =>
            el.ownerDocument.defaultView?.getComputedStyle(el).scrollbarWidth,
        ),
      ).toBe('thin')
    }
    const baseColors = await readScrollbarColors(main, true)
    expect(baseColors.track).toBe('rgba(0, 0, 0, 0)')
    expect(baseColors.thumb).not.toBe('rgba(0, 0, 0, 0)')
  } else {
    // Verify Chromium and WebKit use ::-webkit-scrollbar* rather than being suppressed by standard scrollbar-width/color
    const baseScrollbar = await main.evaluate((el) => {
      const win = el.ownerDocument.defaultView
      if (!win) {
        throw new Error('Expected document to have a defaultView')
      }
      const mainStyle = win.getComputedStyle(el)
      const bar = win.getComputedStyle(el, '::-webkit-scrollbar')
      const track = win.getComputedStyle(el, '::-webkit-scrollbar-track')
      const thumb = win.getComputedStyle(el, '::-webkit-scrollbar-thumb')
      const corner = win.getComputedStyle(el, '::-webkit-scrollbar-corner')
      const button = win.getComputedStyle(el, '::-webkit-scrollbar-button')
      return {
        scrollbarWidthProp: mainStyle.scrollbarWidth,
        // WebKit does not implement `scrollbar-color`, so the property is absent there
        scrollbarColorProp: mainStyle.scrollbarColor ?? 'auto',
        barWidth: bar.width,
        barHeight: bar.height,
        trackBg: track.backgroundColor,
        trackBorderTopStyle: track.borderTopStyle,
        trackBorderRightStyle: track.borderRightStyle,
        trackBorderBottomStyle: track.borderBottomStyle,
        trackBorderLeftStyle: track.borderLeftStyle,
        trackBorderTopWidth: track.borderTopWidth,
        thumbBg: thumb.backgroundColor,
        thumbClip: thumb.backgroundClip,
        thumbRadius: thumb.borderRadius,
        thumbBorderColor: thumb.borderTopColor,
        cornerBg: corner.backgroundColor,
        buttonDisplay: button.display,
      }
    })

    expect(baseScrollbar.scrollbarWidthProp).toBe('auto')
    expect(baseScrollbar.scrollbarColorProp).toBe('auto')
    expect(baseScrollbar.barWidth).toBe('10px')
    expect(baseScrollbar.barHeight).toBe('10px')
    expect(baseScrollbar.trackBg).toBe('rgba(0, 0, 0, 0)')
    expect(baseScrollbar.trackBorderTopStyle).toBe('none')
    expect(baseScrollbar.trackBorderRightStyle).toBe('none')
    expect(baseScrollbar.trackBorderBottomStyle).toBe('none')
    expect(baseScrollbar.trackBorderLeftStyle).toBe('none')
    expect(baseScrollbar.trackBorderTopWidth).toBe('0px')
    expect(baseScrollbar.thumbBg).not.toBe('rgba(0, 0, 0, 0)')
    expect(baseScrollbar.thumbClip).toBe('content-box')
    expect(baseScrollbar.thumbRadius).toBe('9999px')
    expect(baseScrollbar.thumbBorderColor).toBe('rgba(0, 0, 0, 0)')
    expect(baseScrollbar.cornerBg).toBe('rgba(0, 0, 0, 0)')
    expect(baseScrollbar.buttonDisplay).toBe('none')
  }

  // Verify thumb color resolves and meets >= 3:1 contrast across light/dark modes and all configured palettes
  const previewBar = page.getByTestId('theme-preview-bar')
  const thumbColors = new Map<string, string>()
  for (const mode of ['Light', 'Dark'] as const) {
    await previewBar.getByRole('button', { name: mode, exact: true }).click()
    if (mode === 'Dark') {
      await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    } else {
      await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
    }
    for (const palette of [
      { id: 'default', label: 'Default' },
      { id: 'forest', label: 'Forest' },
      { id: 'dusk', label: 'Dusk' },
      { id: 'catppuccin-mocha', label: 'Catppuccin Mocha' },
      { id: 'catppuccin-macchiato', label: 'Catppuccin Macchiato' },
      { id: 'catppuccin-frappe', label: 'Catppuccin Frappé' },
    ] as const) {
      await previewBar.getByRole('combobox', { name: 'Color palette' }).click()
      await page
        .getByRole('option', { name: palette.label, exact: true })
        .click()
      await expect(page.locator('html')).toHaveAttribute(
        'data-palette',
        palette.id,
      )
      await page.mouse.move(0, 0)
      const { thumb: thumbBg, track: trackBg } = await readScrollbarColors(
        main,
        usesStandardScrollbars,
      )
      const resolved = await main.evaluate((el, resolvedThumbBg) => {
        const doc = el.ownerDocument
        const win = doc.defaultView
        if (!win) {
          throw new Error('Expected document to have a defaultView')
        }
        const rootStyle = win.getComputedStyle(doc.documentElement)
        const tokenTrack = rootStyle
          .getPropertyValue('--scrollbar-track')
          .trim()
        const tokenThumb = rootStyle
          .getPropertyValue('--scrollbar-thumb')
          .trim()
        const surfaceColor = rootStyle.getPropertyValue('--surface').trim()

        const canvas = doc.createElement('canvas')
        canvas.width = 1
        canvas.height = 1
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          throw new Error('Expected 2d canvas context')
        }
        const readPixel = (
          color: string,
          baseColor?: string,
        ): [number, number, number] => {
          ctx.clearRect(0, 0, 1, 1)
          if (baseColor) {
            ctx.fillStyle = baseColor
            ctx.fillRect(0, 0, 1, 1)
          }
          ctx.fillStyle = color
          ctx.fillRect(0, 0, 1, 1)
          const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
          return [r, g, b]
        }
        const toLinear = (channel: number) => {
          const normalized = channel / 255
          return normalized <= 0.04045
            ? normalized / 12.92
            : ((normalized + 0.055) / 1.055) ** 2.4
        }
        const luminance = ([r, g, b]: [number, number, number]) =>
          0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
        const contrastOverSurface = (color: string) => {
          const surfaceRgb = readPixel(surfaceColor)
          const compositedRgb = readPixel(color, surfaceColor)
          const l1 = luminance(surfaceRgb)
          const l2 = luminance(compositedRgb)
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
        }

        return {
          tokenTrack,
          tokenContrastRatio: contrastOverSurface(tokenThumb),
          resolvedContrastRatio: contrastOverSurface(resolvedThumbBg),
        }
      }, thumbBg)
      expect(trackBg).toBe('rgba(0, 0, 0, 0)')
      expect(resolved.tokenTrack).toBe('transparent')
      expect(thumbBg).not.toBe('rgba(0, 0, 0, 0)')
      expect(resolved.tokenContrastRatio).toBeGreaterThanOrEqual(3)
      expect(resolved.resolvedContrastRatio).toBeGreaterThanOrEqual(3)
      thumbColors.set(`${mode.toLowerCase()}:${palette.id}`, thumbBg)
    }
  }

  expect(thumbColors.get('light:default')).not.toBe(
    thumbColors.get('dark:default'),
  )
  expect(thumbColors.get('light:forest')).not.toBe(
    thumbColors.get('dark:forest'),
  )
  expect(thumbColors.get('light:dusk')).not.toBe(thumbColors.get('dark:dusk'))
  expect(thumbColors.get('light:catppuccin-mocha')).not.toBe(
    thumbColors.get('dark:catppuccin-mocha'),
  )
  expect(thumbColors.get('light:catppuccin-macchiato')).not.toBe(
    thumbColors.get('dark:catppuccin-macchiato'),
  )
  expect(thumbColors.get('light:catppuccin-frappe')).not.toBe(
    thumbColors.get('dark:catppuccin-frappe'),
  )
  expect(thumbColors.get('light:default')).not.toBe(
    thumbColors.get('light:forest'),
  )
  expect(thumbColors.get('light:forest')).not.toBe(
    thumbColors.get('light:dusk'),
  )

  // Verify direct --scrollbar-thumb override and global --fg theme override both apply immediately
  const root = page.locator('html')
  const readThumb = async () =>
    (await readScrollbarColors(main, usesStandardScrollbars)).thumb
  const thumbWithRootOverride = async (property: string, value: string) => {
    await root.evaluate(
      (el, [name, override]) => el.style.setProperty(name, override),
      [property, value],
    )
    const thumb = await readThumb()
    await root.evaluate((el, name) => el.style.removeProperty(name), property)
    return thumb
  }

  const thumbBeforeOverrides = await readThumb()
  expect(
    await thumbWithRootOverride('--scrollbar-thumb', 'rgb(12, 123, 234)'),
  ).toBe('rgb(12, 123, 234)')
  expect(await thumbWithRootOverride('--fg', 'rgb(10, 120, 220)')).not.toBe(
    thumbBeforeOverrides,
  )

  // Verify .no-scrollbar on SidebarContent still suppresses scrollbars cleanly
  const sidebarContent = page.locator('[data-slot="sidebar-content"]').first()
  await expect(sidebarContent).toBeVisible()
  const sidebarScrollbar = await sidebarContent.evaluate((el) => {
    const win = el.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    const style = win.getComputedStyle(el)
    const bar = win.getComputedStyle(el, '::-webkit-scrollbar')
    return {
      scrollbarWidth: style.scrollbarWidth,
      barDisplay: bar.display,
      gutterWidth: el.offsetWidth - el.clientWidth,
    }
  })

  expect(sidebarScrollbar.scrollbarWidth).toBe('none')
  if (usesStandardScrollbars) {
    expect(await readDeclaredScrollbarWidths(sidebarContent)).toContain('none')
  } else {
    expect(sidebarScrollbar.barDisplay).toBe('none')
  }
  expect(sidebarScrollbar.gutterWidth).toBe(0)
})

test('serves build manifest version.json with a production buildId and version', async ({
  request,
}) => {
  const response = await request.get('/version.json')
  expect(response.ok()).toBe(true)

  const manifest = (await response.json()) as {
    buildId?: unknown
    version?: unknown
    builtAt?: unknown
  }

  expect(typeof manifest.buildId).toBe('string')
  expect((manifest.buildId as string).length).toBeGreaterThan(0)
  expect(manifest.buildId).not.toBe('dev')
  expect(typeof manifest.version).toBe('string')
  expect((manifest.version as string).length).toBeGreaterThan(0)
  expect(typeof manifest.builtAt).toBe('string')
  expect(Number.isNaN(Date.parse(manifest.builtAt as string))).toBe(false)
})

test('omits sidebar rail, borders inset content frame, styles active submenu bold, and clears macOS traffic lights across all sidebar states', async ({
  page,
}) => {
  const primaryModifier = process.platform === 'darwin' ? 'Meta' : 'Control'
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/design-system/components')
  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  const sidebar = page.locator('[data-slot="sidebar"]').first()
  const sidebarContainer = page
    .locator('[data-slot="sidebar-container"]')
    .first()
  const sidebarHeader = page.getByTestId('app-sidebar-header')
  const inset = page.locator('[data-slot="sidebar-inset"]')
  const trigger = page.getByTestId('floating-sidebar-trigger')
  const main = page.getByRole('main')

  // Empty top bar is omitted by default
  await expect(page.getByTestId('app-shell-header')).toHaveCount(0)

  // 1. SidebarRail is completely removed in expanded and collapsed states
  await expect(
    page.locator('[data-slot="sidebar-rail"], [data-sidebar="rail"]'),
  ).toHaveCount(0)

  // 2. Inset content frame renders a visible 1px border in both light and dark modes
  const readInsetBorder = () =>
    inset.evaluate((el) => {
      const win = el.ownerDocument.defaultView
      if (!win) {
        throw new Error('Expected document to have a defaultView')
      }
      const style = win.getComputedStyle(el)
      return {
        topWidth: style.borderTopWidth,
        rightWidth: style.borderRightWidth,
        bottomWidth: style.borderBottomWidth,
        leftWidth: style.borderLeftWidth,
        topStyle: style.borderTopStyle,
        topColor: style.borderTopColor,
      }
    })

  for (const mode of ['Light', 'Dark'] as const) {
    await page
      .getByTestId('theme-preview-bar')
      .getByRole('button', { name: mode, exact: true })
      .click()
    const border = await readInsetBorder()
    expect(border.topWidth).toBe('1px')
    expect(border.rightWidth).toBe('1px')
    expect(border.bottomWidth).toBe('1px')
    expect(border.leftWidth).toBe('1px')
    expect(border.topStyle).toBe('solid')
    expect(border.topColor).not.toBe('rgba(0, 0, 0, 0)')
  }
  await page
    .getByTestId('theme-preview-bar')
    .getByRole('button', { name: 'Light', exact: true })
    .click()

  // 3. Active submenu item is bold/medium weight (>= 500) while inactive sibling stays normal (400)
  const componentsSubLink = sidebar.getByRole('link', { name: 'Components' })
  const foundationsSubLink = sidebar.getByRole('link', { name: 'Foundations' })
  await expect(componentsSubLink).toHaveAttribute('data-active', '')
  await expect(foundationsSubLink).not.toHaveAttribute('data-active', '')

  const activeWeight = await componentsSubLink.evaluate((el) => {
    const win = el.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    return Number(win.getComputedStyle(el).fontWeight)
  })
  const inactiveWeight = await foundationsSubLink.evaluate((el) => {
    const win = el.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    return Number(win.getComputedStyle(el).fontWeight)
  })
  expect(activeWeight).toBeGreaterThanOrEqual(500)
  expect(inactiveWeight).toBeLessThan(activeWeight)

  // 4. Desktop SidebarTrigger lives in the sidebar footer in icon mode across variants and states
  for (const variant of ['inset', 'sidebar'] as const) {
    await page.getByTestId(`sidebar-variant-${variant}`).click()
    await expect(sidebar).toHaveAttribute('data-variant', variant)
    await page.getByTestId('sidebar-collapsible-icon').click()

    for (const targetState of ['expanded', 'collapsed'] as const) {
      const currentState = await sidebar.getAttribute('data-state')
      if (currentState !== targetState) {
        await page.keyboard.press(`${primaryModifier}+b`)
        await expect(sidebar).toHaveAttribute('data-state', targetState)
      }

      await expect(trigger).toHaveCount(0)
    }
  }

  // Restore expanded state before simulated macOS overlay checks
  if ((await sidebar.getAttribute('data-state')) !== 'expanded') {
    await page.keyboard.press(`${primaryModifier}+b`)
    await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  }

  // 5. Simulated macOS overlay window chrome clears the traffic-light zone across all
  //    variants (inset, sidebar, floating), collapse modes (icon, offcanvas), and states
  const appShell = page.getByTestId('app-shell')
  await appShell.evaluate((el) => {
    el.setAttribute('data-macos-window-chrome', '')
    if (!el.querySelector('[data-macos-titlebar]')) {
      const bar = el.ownerDocument.createElement('div')
      bar.setAttribute('data-macos-titlebar', '')
      bar.setAttribute('data-app-chrome', '')
      bar.setAttribute('aria-hidden', 'true')
      el.prepend(bar)
    }
  })

  // Traffic light bounding rect for trafficLightPosition { x: 16, y: 17 } on macOS
  // (three 12px circles spaced 20px apart -> x: 16..70, y: 12..26)
  const trafficLightRect = { x: 16, y: 12, width: 54, height: 14 }
  const rectsOverlap = (
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number },
  ) =>
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y

  for (const variant of ['inset', 'sidebar', 'floating'] as const) {
    await page.getByTestId(`sidebar-variant-${variant}`).click()
    await expect(sidebar).toHaveAttribute('data-variant', variant)

    for (const collapsible of ['icon', 'offcanvas'] as const) {
      await page.getByTestId(`sidebar-collapsible-${collapsible}`).click()

      for (const targetState of ['expanded', 'collapsed'] as const) {
        const currentState = await sidebar.getAttribute('data-state')
        if (currentState !== targetState) {
          await page.keyboard.press(`${primaryModifier}+b`)
          await expect(sidebar).toHaveAttribute('data-state', targetState)
        }

        await expect(
          page.locator('[data-slot="sidebar-rail"], [data-sidebar="rail"]'),
        ).toHaveCount(0)

        const insetBox = await requireBoundingBox(inset)

        expect(
          rectsOverlap(trafficLightRect, insetBox),
          `${variant}/${collapsible}/${targetState}: inset overlaps traffic lights`,
        ).toBe(false)

        if (targetState === 'collapsed' && collapsible === 'offcanvas') {
          await expect(trigger).toBeVisible()
          const triggerBox = await requireBoundingBox(trigger)
          expect(
            rectsOverlap(trafficLightRect, triggerBox),
            `${variant}/${collapsible}/${targetState}: trigger overlaps traffic lights`,
          ).toBe(false)
        } else {
          await expect(trigger).toHaveCount(0)
          const sidebarContainerBox = await requireBoundingBox(sidebarContainer)
          const sidebarHeaderBox = await requireBoundingBox(sidebarHeader)
          expect(
            rectsOverlap(trafficLightRect, sidebarContainerBox),
            `${variant}/${collapsible}/${targetState}: sidebar container overlaps traffic lights`,
          ).toBe(false)
          expect(
            rectsOverlap(trafficLightRect, sidebarHeaderBox),
            `${variant}/${collapsible}/${targetState}: sidebar header overlaps traffic lights`,
          ).toBe(false)
        }

        const metrics = await readScrollMetrics(main)
        expect(metrics.docScrollHeight).toBeLessThanOrEqual(metrics.innerHeight)
        expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.innerWidth)
      }
    }
  }

  // Entering macOS fullscreen drops the top titlebar safe-area inset cleanly
  const insetYBeforeFullscreen = (await requireBoundingBox(inset)).y
  expect(insetYBeforeFullscreen).toBeGreaterThanOrEqual(38)

  await appShell.evaluate((el) => {
    el.setAttribute('data-macos-fullscreen', '')
  })
  const insetYInFullscreen = (await requireBoundingBox(inset)).y
  expect(insetYInFullscreen).toBeLessThan(insetYBeforeFullscreen)
})

test('themes Sonner toasts and action/cancel buttons from active palette tokens', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()

  // Trigger the real UpdateNotifier info toast (description + action + cancel buttons)
  await page.locator('body').evaluate((body) => {
    const win = body.ownerDocument.defaultView
    if (!win) {
      throw new Error('Expected document to have a defaultView')
    }
    win.dispatchEvent(new win.Event('vite:preloadError'))
  })

  const toastItem = page.locator('[data-sonner-toast]').first()
  await expect(toastItem).toBeVisible()
  await expect(toastItem).not.toHaveAttribute('data-rich-colors', 'true')
  await expect(toastItem).toContainText('A new version is available')

  const description = toastItem.locator('[data-description]')
  const actionButton = toastItem.getByRole('button', { name: 'Refresh' })
  const cancelButton = toastItem.getByRole('button', { name: 'Dismiss' })
  await expect(description).toBeVisible()
  await expect(actionButton).toBeVisible()
  await expect(cancelButton).toBeVisible()

  const readToastColors = () =>
    toastItem.evaluate((el) => {
      const doc = el.ownerDocument
      const win = doc.defaultView
      if (!win) {
        throw new Error('Expected document to have a defaultView')
      }
      const resolveTokenColor = (token: string) => {
        const probe = doc.createElement('span')
        probe.style.color = `var(${token})`
        doc.body.appendChild(probe)
        const resolved = win.getComputedStyle(probe).color
        probe.remove()
        return resolved
      }
      const descEl = el.querySelector('[data-description]')
      const actionEl = el.querySelector('[data-button][data-action]')
      const cancelEl = el.querySelector('[data-button][data-cancel]')
      if (!descEl || !actionEl || !cancelEl) {
        throw new Error('Expected toast description, action, and cancel nodes')
      }
      const toastStyle = win.getComputedStyle(el)
      const descStyle = win.getComputedStyle(descEl)
      const actionStyle = win.getComputedStyle(actionEl)
      const cancelStyle = win.getComputedStyle(cancelEl)
      return {
        toastBg: toastStyle.backgroundColor,
        toastColor: toastStyle.color,
        toastBorder: toastStyle.borderTopColor,
        descriptionColor: descStyle.color,
        actionBg: actionStyle.backgroundColor,
        actionColor: actionStyle.color,
        cancelBg: cancelStyle.backgroundColor,
        cancelColor: cancelStyle.color,
        cancelBorder: cancelStyle.borderTopColor,
        tokens: {
          popover: resolveTokenColor('--popover'),
          popoverForeground: resolveTokenColor('--popover-foreground'),
          border: resolveTokenColor('--border'),
          mutedForeground: resolveTokenColor('--muted-foreground'),
          primary: resolveTokenColor('--primary'),
          primaryForeground: resolveTokenColor('--primary-foreground'),
          secondary: resolveTokenColor('--secondary'),
          secondaryForeground: resolveTokenColor('--secondary-foreground'),
        },
      }
    })

  const snapshots = new Map<
    string,
    Awaited<ReturnType<typeof readToastColors>>
  >()

  for (const scenario of [
    {
      key: 'light:forest',
      mode: 'Light',
      paletteId: 'forest',
      paletteLabel: 'Forest',
    },
    {
      key: 'dark:catppuccin-mocha',
      mode: 'Dark',
      paletteId: 'catppuccin-mocha',
      paletteLabel: 'Catppuccin Mocha',
    },
  ] as const) {
    await page.getByRole('combobox', { name: 'Mode' }).click()
    await page.getByRole('option', { name: scenario.mode, exact: true }).click()
    await page.getByRole('combobox', { name: 'Color theme' }).click()
    await page
      .getByRole('option', { name: scenario.paletteLabel, exact: true })
      .click()
    await expect(page.locator('html')).toHaveAttribute(
      'data-palette',
      scenario.paletteId,
    )

    const colors = await readToastColors()
    expect(colors.toastBg).toBe(colors.tokens.popover)
    expect(colors.toastColor).toBe(colors.tokens.popoverForeground)
    expect(colors.toastBorder).toBe(colors.tokens.border)
    expect(colors.descriptionColor).toBe(colors.tokens.mutedForeground)
    expect(colors.actionBg).toBe(colors.tokens.primary)
    expect(colors.actionColor).toBe(colors.tokens.primaryForeground)
    expect(colors.cancelBg).toBe(colors.tokens.secondary)
    expect(colors.cancelColor).toBe(colors.tokens.secondaryForeground)
    expect(colors.cancelBorder).toBe(colors.tokens.border)
    snapshots.set(scenario.key, colors)
  }

  expect(snapshots.get('light:forest')?.toastBg).not.toBe(
    snapshots.get('dark:catppuccin-mocha')?.toastBg,
  )
  expect(snapshots.get('light:forest')?.actionBg).not.toBe(
    snapshots.get('dark:catppuccin-mocha')?.actionBg,
  )
  expect(snapshots.get('light:forest')?.cancelBg).not.toBe(
    snapshots.get('dark:catppuccin-mocha')?.cancelBg,
  )

  // Verify opaque hover backgrounds and WCAG AA >= 4.5:1 contrast for both action
  // and cancel buttons across all 6 built-in palettes in both light and dark modes
  const readButtonContrast = (button: Locator) =>
    button.evaluate((el) => {
      const doc = el.ownerDocument
      const win = doc.defaultView
      if (!win) {
        throw new Error('Expected document to have a defaultView')
      }
      const style = win.getComputedStyle(el)
      const canvas = doc.createElement('canvas')
      canvas.width = 1
      canvas.height = 1
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('Expected 2d canvas context')
      }
      const readRgba = (color: string, baseColor?: string) => {
        ctx.clearRect(0, 0, 1, 1)
        if (baseColor) {
          ctx.fillStyle = baseColor
          ctx.fillRect(0, 0, 1, 1)
        }
        ctx.fillStyle = color
        ctx.fillRect(0, 0, 1, 1)
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
        return { r, g, b, a }
      }
      const toLinear = (channel: number) => {
        const normalized = channel / 255
        return normalized <= 0.04045
          ? normalized / 12.92
          : ((normalized + 0.055) / 1.055) ** 2.4
      }
      const luminance = (rgb: { r: number; g: number; b: number }) =>
        0.2126 * toLinear(rgb.r) +
        0.7152 * toLinear(rgb.g) +
        0.0722 * toLinear(rgb.b)

      const popoverProbe = doc.createElement('span')
      popoverProbe.style.backgroundColor = 'var(--popover)'
      doc.body.appendChild(popoverProbe)
      const popoverBg = win.getComputedStyle(popoverProbe).backgroundColor
      popoverProbe.remove()

      const rawBg = readRgba(style.backgroundColor)
      const compositedBg = readRgba(style.backgroundColor, popoverBg)
      const fg = readRgba(style.color, style.backgroundColor)
      const l1 = luminance(compositedBg)
      const l2 = luminance(fg)
      return {
        alpha: rawBg.a,
        contrast: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05),
      }
    })

  for (const mode of ['Light', 'Dark'] as const) {
    await page.getByRole('combobox', { name: 'Mode' }).click()
    await page.getByRole('option', { name: mode, exact: true }).click()

    for (const palette of [
      { id: 'default', label: 'Default' },
      { id: 'forest', label: 'Forest' },
      { id: 'dusk', label: 'Dusk' },
      { id: 'catppuccin-mocha', label: 'Catppuccin Mocha' },
      { id: 'catppuccin-macchiato', label: 'Catppuccin Macchiato' },
      { id: 'catppuccin-frappe', label: 'Catppuccin Frappé' },
    ] as const) {
      await page.getByRole('combobox', { name: 'Color theme' }).click()
      await page
        .getByRole('option', { name: palette.label, exact: true })
        .click()
      await expect(page.locator('html')).toHaveAttribute(
        'data-palette',
        palette.id,
      )

      await actionButton.hover()
      const actionHover = await readButtonContrast(actionButton)
      expect(
        actionHover.alpha,
        `${mode}/${palette.id} action hover alpha`,
      ).toBe(255)
      expect(
        actionHover.contrast,
        `${mode}/${palette.id} action hover contrast`,
      ).toBeGreaterThanOrEqual(4.5)

      await cancelButton.hover()
      const cancelHover = await readButtonContrast(cancelButton)
      expect(
        cancelHover.alpha,
        `${mode}/${palette.id} cancel hover alpha`,
      ).toBe(255)
      expect(
        cancelHover.contrast,
        `${mode}/${palette.id} cancel hover contrast`,
      ).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('left-aligns Glass Ambient gradient heading and stretches presets across sm+ and desktop viewports', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()

  await page.getByRole('combobox', { name: 'Color theme' }).click()
  await page.getByRole('option', { name: 'Glass', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'glass')

  const picker = page.getByTestId('settings-glass-backdrop-picker')
  await expect(picker).toBeVisible()

  const sidebar = page.locator('[data-slot="sidebar"]').first()
  const main = page.locator('main')

  for (const viewport of [
    { width: 390, height: 844, desktopSidebar: false },
    { width: 640, height: 720, desktopSidebar: false },
    { width: 1280, height: 720, desktopSidebar: true },
  ]) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    })
    if (viewport.desktopSidebar) {
      await expect(sidebar).toBeVisible()
    } else {
      await expect(sidebar).toBeHidden()
    }

    const metrics = await main.evaluate((mainEl) => {
      const doc = mainEl.ownerDocument
      const win = doc.defaultView
      if (!win) {
        throw new Error('Expected document to have a defaultView')
      }
      const items = [
        ...doc.querySelectorAll('[data-settings-group] [data-slot="item"]'),
      ]
      const colorThemeRowEl = items.find((el) =>
        el.textContent?.includes('Color theme'),
      )
      const ambientRowEl = items.find((el) =>
        el.textContent?.includes('Ambient gradient'),
      )
      const pickerEl = doc.querySelector(
        '[data-testid="settings-glass-backdrop-picker"]',
      )
      if (!colorThemeRowEl || !ambientRowEl || !pickerEl) {
        throw new Error('Expected Settings rows and preset picker')
      }
      const colorThemeTitleEl = colorThemeRowEl.querySelector(
        '[data-slot="item-title"]',
      )
      const ambientTitleEl = ambientRowEl.querySelector(
        '[data-slot="item-title"]',
      )
      const ambientDescriptionEl = ambientRowEl.querySelector(
        '[data-slot="item-description"]',
      )
      if (!colorThemeTitleEl || !ambientTitleEl || !ambientDescriptionEl) {
        throw new Error('Expected item title and description elements')
      }
      const ambientRowStyle = win.getComputedStyle(ambientRowEl)
      const toBox = (el: {
        getBoundingClientRect: () => { x: number; width: number }
      }) => {
        const rect = el.getBoundingClientRect()
        return { x: rect.x, width: rect.width }
      }
      return {
        colorThemeTitle: toBox(colorThemeTitleEl),
        ambientRow: toBox(ambientRowEl),
        ambientTitle: toBox(ambientTitleEl),
        ambientDescription: toBox(ambientDescriptionEl),
        picker: toBox(pickerEl),
        rowPaddingRight: Number.parseFloat(ambientRowStyle.paddingRight),
        alignItems: ambientRowStyle.alignItems,
        flexDirection: ambientRowStyle.flexDirection,
        docScrollWidth: doc.documentElement.scrollWidth,
        innerWidth: win.innerWidth,
        mainScrollWidth: mainEl.scrollWidth,
        mainClientWidth: mainEl.clientWidth,
      }
    })

    expect(
      metrics.flexDirection,
      `ambient row flex-direction at ${viewport.width}px`,
    ).toBe('column')
    expect(
      metrics.alignItems,
      `ambient row align-items at ${viewport.width}px`,
    ).toBe('stretch')

    // Title, description, and preset grid stay flush with Color theme's left edge
    expect(
      Math.abs(metrics.ambientTitle.x - metrics.colorThemeTitle.x),
      `ambient title left alignment at ${viewport.width}px`,
    ).toBeLessThanOrEqual(1)
    expect(
      Math.abs(metrics.ambientDescription.x - metrics.colorThemeTitle.x),
      `ambient description left alignment at ${viewport.width}px`,
    ).toBeLessThanOrEqual(1)
    expect(
      Math.abs(metrics.picker.x - metrics.colorThemeTitle.x),
      `preset picker left alignment at ${viewport.width}px`,
    ).toBeLessThanOrEqual(1)

    // Preset grid stretches across the row's full inner width (matching horizontal padding)
    expect(
      Math.abs(
        metrics.ambientRow.x +
          metrics.ambientRow.width -
          metrics.rowPaddingRight -
          (metrics.picker.x + metrics.picker.width),
      ),
      `preset picker right edge at ${viewport.width}px`,
    ).toBeLessThanOrEqual(1)

    // Zero horizontal overflow on both the document and main scroll container
    expect(
      metrics.docScrollWidth,
      `document horizontal overflow at ${viewport.width}px`,
    ).toBeLessThanOrEqual(metrics.innerWidth)
    expect(
      metrics.mainScrollWidth,
      `main horizontal overflow at ${viewport.width}px`,
    ).toBeLessThanOrEqual(metrics.mainClientWidth)
  }
})
