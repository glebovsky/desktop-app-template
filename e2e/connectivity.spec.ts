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
