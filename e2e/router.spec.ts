import { expect, test } from '@playwright/test'

test('preloads route chunks on sidebar link hover before clicking', async ({
  page,
}) => {
  const requestedScripts = new Set<string>()
  page.on('response', (response) => {
    const url = response.url()
    if (url.includes('/assets/') && url.endsWith('.js')) {
      requestedScripts.add(url)
    }
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /^Welcome to .+$/,
  )

  const settingsChunkPattern = /\/assets\/settings-[^/]+\.js$/
  const componentsChunkPattern = /\/assets\/components-[^/]+\.js$/

  // Neither chunk is loaded on the initial Home view.
  expect(
    [...requestedScripts].some((url) => settingsChunkPattern.test(url)),
  ).toBe(false)
  expect(
    [...requestedScripts].some((url) => componentsChunkPattern.test(url)),
  ).toBe(false)

  const sidebar = page.locator('[data-slot="sidebar"]').first()

  // Hovering a sidebar link triggers intent preloading before any click.
  const settingsPreload = page.waitForResponse(
    (response) => settingsChunkPattern.test(response.url()) && response.ok(),
  )
  await sidebar.getByRole('link', { name: 'Settings' }).hover()
  await settingsPreload

  const componentsPreload = page.waitForResponse(
    (response) => componentsChunkPattern.test(response.url()) && response.ok(),
  )
  await sidebar.getByRole('link', { name: 'Components' }).hover()
  await componentsPreload

  // Clicking the preloaded link still navigates cleanly.
  await sidebar.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
})

test('restores <main> scroll position on back navigation and keeps hash scrolling working', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/design-system/components')
  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()

  const main = page.getByTestId('app-shell-main')
  const mainBox = await main.boundingBox()
  if (!mainBox) {
    throw new Error('Expected <main> to have a bounding box')
  }

  // Scroll <main> down via real wheel input so the scroll listener records it.
  await page.mouse.move(
    mainBox.x + mainBox.width / 2,
    mainBox.y + mainBox.height / 2,
  )
  await page.mouse.wheel(0, 600)

  await expect
    .poll(() => main.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(200)

  // Wait one frame to guarantee the browser scroll event has settled.
  const savedScrollTop = await main.evaluate(
    (el) =>
      new Promise<number>((resolve) => {
        const win = el.ownerDocument.defaultView
        if (!win) {
          resolve(el.scrollTop)
          return
        }
        win.requestAnimationFrame(() => resolve(el.scrollTop))
      }),
  )
  expect(savedScrollTop).toBeGreaterThan(200)

  // Forward navigation resets <main> scrollTop to 0.
  await page
    .locator('[data-slot="sidebar"]')
    .first()
    .getByRole('link', { name: 'Foundations' })
    .click()
  await expect(page).toHaveURL(/\/design-system\/?$/)
  await expect(
    page.getByRole('heading', { name: 'Foundations & Visual Tokens' }),
  ).toBeVisible()
  await expect.poll(() => main.evaluate((el) => el.scrollTop)).toBe(0)

  // Back navigation restores the previous <main> scroll offset.
  await page.goBack()
  await expect(page).toHaveURL(/\/design-system\/components$/)
  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()
  await expect
    .poll(async () => {
      const current = await main.evaluate((el) => el.scrollTop)
      return Math.abs(current - savedScrollTop)
    })
    .toBeLessThanOrEqual(2)

  // Hash navigation still scrolls the target element inside <main>.
  await main.evaluate((el) => {
    el.scrollTop = 0
  })
  await expect.poll(() => main.evaluate((el) => el.scrollTop)).toBe(0)

  const targetCard = page.getByTestId('gallery-card-navigation')
  await targetCard.evaluate((el) => {
    el.id = 'e2e-hash-target'
  })
  await main.evaluate((el) => {
    const link = el.ownerDocument.createElement('a')
    link.href = '#e2e-hash-target'
    link.textContent = 'Jump to navigation card'
    link.dataset.testid = 'e2e-hash-link'
    el.prepend(link)
  })
  await page.getByTestId('e2e-hash-link').click()

  await expect(page).toHaveURL(/\/design-system\/components#e2e-hash-target$/)
  await expect
    .poll(() => main.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
  expect(
    await main.evaluate((el) => el.ownerDocument.defaultView?.scrollY ?? -1),
  ).toBe(0)
})

test('updates document.title, focuses page headings, and announces navigation to screen readers', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /^Welcome to .+$/,
  )
  await expect(page).toHaveTitle(/^Home — .+$/)

  const announcer = page.getByTestId('route-announcer')
  await expect(announcer).toHaveText('')

  const sidebar = page.locator('[data-slot="sidebar"]').first()

  await sidebar.getByRole('link', { name: 'Foundations' }).click()
  await expect(page).toHaveURL(/\/design-system\/?$/)
  const foundationsHeading = page.getByRole('heading', {
    name: 'Foundations & Visual Tokens',
  })
  await expect(foundationsHeading).toBeVisible()
  await expect(foundationsHeading).toBeFocused()
  await expect(page).toHaveTitle(/^Design System \/ Foundations — .+$/)
  await expect(announcer).toHaveText('Navigated to Design System / Foundations')

  await sidebar.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  const settingsHeading = page.getByRole('heading', { name: 'Settings' })
  await expect(settingsHeading).toBeVisible()
  await expect(settingsHeading).toBeFocused()
  await expect(page).toHaveTitle(/^Settings — .+$/)
  await expect(announcer).toHaveText('Navigated to Settings')

  await page.goto('/does-not-exist')
  await expect(page.getByTestId('not-found-page')).toBeVisible()
  await expect(page).toHaveTitle(/^Not Found — .+$/)
})
