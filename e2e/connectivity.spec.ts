import { expect, test } from '@playwright/test'

test('loads version.json on Home, pauses queries and shows offline indicator when offline, and resumes on reconnect', async ({
  page,
  context,
}) => {
  let manifestRequests = 0
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/version.json') {
      manifestRequests += 1
    }
  })

  await page.goto('/')

  await expect(page.getByTestId('build-manifest-loaded')).toBeVisible()
  await expect(page.getByTestId('build-manifest-version')).not.toHaveText('')
  await expect(page.getByTestId('build-manifest-build-id')).not.toHaveText(
    'dev',
  )
  await expect(page.getByTestId('offline-indicator')).toBeHidden()
  expect(manifestRequests).toBeGreaterThanOrEqual(1)

  const requestsBeforeOffline = manifestRequests

  try {
    await context.setOffline(true)

    const offlineIndicator = page.getByTestId('offline-indicator')
    await expect(offlineIndicator).toBeVisible()
    await expect(offlineIndicator).toHaveAttribute('role', 'status')
    await expect(offlineIndicator).toHaveText('Offline')

    await page.getByTestId('build-manifest-refresh').click()
    await expect(page.getByTestId('build-manifest-paused')).toContainText(
      'Refresh paused while offline',
    )
    expect(manifestRequests).toBe(requestsBeforeOffline)

    const resumedManifest = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/version.json' && response.ok(),
    )
    await context.setOffline(false)

    await resumedManifest
    await expect(offlineIndicator).toBeHidden()
    await expect(page.getByTestId('build-manifest-paused')).toBeHidden()
    expect(manifestRequests).toBeGreaterThan(requestsBeforeOffline)
  } finally {
    await context.setOffline(false)
  }
})

test('keeps long breadcrumbs inside header bounds while offline at 320px width', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/design-system/typography')

  const header = page.getByTestId('app-shell-header')
  const breadcrumb = header.locator('[data-slot="breadcrumb"]')
  const breadcrumbPage = header.locator('[data-slot="breadcrumb-page"]')
  await expect(breadcrumbPage).toHaveText('Design System / Typography')

  try {
    await context.setOffline(true)

    const offlineIndicator = page.getByTestId('offline-indicator')
    await expect(offlineIndicator).toBeVisible()
    await expect(offlineIndicator).toHaveAttribute('role', 'status')
    await expect(offlineIndicator).toHaveAttribute(
      'aria-label',
      'You are offline',
    )

    const headerBox = await header.boundingBox()
    const breadcrumbBox = await breadcrumb.boundingBox()
    const pageBox = await breadcrumbPage.boundingBox()
    const badgeBox = await offlineIndicator.boundingBox()

    expect(headerBox).not.toBeNull()
    expect(breadcrumbBox).not.toBeNull()
    expect(pageBox).not.toBeNull()
    expect(badgeBox).not.toBeNull()

    if (!headerBox || !breadcrumbBox || !pageBox || !badgeBox) return

    expect(breadcrumbBox.y).toBeGreaterThanOrEqual(headerBox.y)
    expect(breadcrumbBox.y + breadcrumbBox.height).toBeLessThanOrEqual(
      headerBox.y + headerBox.height,
    )
    expect(pageBox.y).toBeGreaterThanOrEqual(headerBox.y)
    expect(pageBox.y + pageBox.height).toBeLessThanOrEqual(
      headerBox.y + headerBox.height,
    )
    expect(breadcrumbBox.x + breadcrumbBox.width).toBeLessThanOrEqual(
      badgeBox.x + 1,
    )
    expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(
      headerBox.x + headerBox.width,
    )
  } finally {
    await context.setOffline(false)
  }
})
