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

test('keeps floating sidebar trigger, offline indicator, and heading clear at 320px width', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/design-system/typography')

  await expect(page.getByTestId('app-shell-header')).toHaveCount(0)
  const trigger = page.getByTestId('floating-sidebar-trigger')
  const heading = page.getByRole('heading', { level: 1 })
  await expect(trigger).toBeVisible()
  await expect(heading).toBeVisible()

  try {
    await context.setOffline(true)

    const offlineIndicator = page.getByTestId('offline-indicator')
    await expect(offlineIndicator).toBeVisible()
    await expect(offlineIndicator).toHaveAttribute('role', 'status')
    await expect(offlineIndicator).toHaveAttribute(
      'aria-label',
      'You are offline',
    )

    const triggerBox = await trigger.boundingBox()
    const headingBox = await heading.boundingBox()
    const badgeBox = await offlineIndicator.boundingBox()

    expect(triggerBox).not.toBeNull()
    expect(headingBox).not.toBeNull()
    expect(badgeBox).not.toBeNull()

    if (!triggerBox || !headingBox || !badgeBox) return

    // Floating trigger (top-left) and offline pill (top-right) stay inside viewport and clear of each other and <h1>
    expect(triggerBox.x).toBeGreaterThanOrEqual(0)
    expect(triggerBox.x + triggerBox.width).toBeLessThan(badgeBox.x)
    expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(320)
    expect(headingBox.y).toBeGreaterThanOrEqual(
      triggerBox.y + triggerBox.height,
    )
    expect(headingBox.y).toBeGreaterThanOrEqual(badgeBox.y + badgeBox.height)
  } finally {
    await context.setOffline(false)
  }
})
