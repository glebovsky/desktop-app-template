import { expect, test } from '@playwright/test'

const externalUrl = 'https://tauri.app/'

test('the Home page external link opens a new tab without an opener and keeps the app in place', async ({
  page,
  context,
}) => {
  // Answer the external site locally so the test does not depend on the network.
  await context.route(`${externalUrl}**`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>External stub</title>',
    }),
  )

  await page.goto('/')
  const link = page.getByRole('link', { name: 'Tauri documentation' })
  await expect(link).toHaveAttribute('href', externalUrl)
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')

  // `context.waitForEvent('page')` sees the tab in every engine. The `popup`
  // event on the page is not reliable for `noopener` links.
  const [externalPage] = await Promise.all([
    context.waitForEvent('page'),
    link.click(),
  ])
  await externalPage.waitForLoadState('domcontentloaded')

  expect(externalPage.url()).toBe(externalUrl)
  await expect(externalPage).toHaveTitle('External stub')
  expect(
    await externalPage.evaluate(
      () => (globalThis as { opener?: unknown }).opener ?? null,
    ),
  ).toBeNull()
  expect(
    await externalPage.evaluate(
      () =>
        (globalThis as unknown as { document: { referrer: string } }).document
          .referrer,
    ),
  ).toBe('')

  // The app tab did not navigate.
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /^Welcome to .+$/,
  )
})
