import { expect, type Page, test } from '@playwright/test'

const smokeRoutes = [
  '/',
  '/design-system',
  '/design-system/components',
  '/design-system/typography',
  '/settings',
  '/does-not-exist',
]

const violationPrefix = '[csp-violation]'

// The E2E tsconfig has no DOM lib, so type the one page API the reporter uses.
interface CspViolationTarget {
  addEventListener(
    type: 'securitypolicyviolation',
    listener: (event: {
      effectiveDirective: string
      blockedURI: string
      documentURI: string
    }) => void,
  ): void
}

/**
 * Collects CSP reports from two engine-neutral channels: the DOM
 * `securitypolicyviolation` event (relayed through the console so it survives
 * navigations) and the browser's own CSP console messages.
 */
async function collectCspReports(page: Page): Promise<string[]> {
  const reports: string[] = []

  page.on('console', (message) => {
    const text = message.text()
    if (
      text.startsWith(violationPrefix) ||
      /content[- ]security[- ]policy/i.test(text)
    ) {
      reports.push(text)
    }
  })

  await page.addInitScript((prefix) => {
    // The event bubbles from the document to the window in every engine.
    const pageWindow = globalThis as unknown as CspViolationTarget
    pageWindow.addEventListener('securitypolicyviolation', (event) => {
      console.error(
        `${prefix} ${event.effectiveDirective} blocked ${event.blockedURI || 'inline'} on ${event.documentURI}`,
      )
    })
  }, violationPrefix)

  return reports
}

/** Resolves once every console message emitted so far has reached the test. */
async function flushConsole(page: Page) {
  const sentinel = `[csp-flush] ${Date.now()}`
  await Promise.all([
    page.waitForEvent('console', (message) => message.text() === sentinel),
    page.evaluate((text) => console.info(text), sentinel),
  ])
}

async function expectEnforcedPolicy(page: Page) {
  const policy = page.locator('meta[http-equiv="Content-Security-Policy"]')
  await expect(policy).toHaveCount(1)
  await expect(policy).toHaveAttribute('content', /script-src 'self'(;|$)/)
  await expect(policy).toHaveAttribute('content', /connect-src 'self'/)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`runs the smoke routes, command palette, select, and toast with zero CSP violations in ${colorScheme} mode`, async ({
    page,
  }) => {
    const reports = await collectCspReports(page)
    await page.emulateMedia({ colorScheme })

    for (const route of smokeRoutes) {
      await page.goto(route)
      await expect(page.getByRole('main')).toBeVisible()
      await expectEnforcedPolicy(page)
      if (colorScheme === 'dark') {
        await expect(page.locator('html')).toHaveClass(/\bdark\b/)
      } else {
        await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
      }
    }

    await page.goto('/design-system/components')
    await expect(
      page.getByRole('heading', { name: 'Composed App Preview' }),
    ).toBeVisible()

    // Command palette
    await page.getByRole('button', { name: 'Open command palette' }).click()
    const paletteDialog = page.getByTestId('command-palette')
    await expect(paletteDialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(paletteDialog).toBeHidden()

    // Select popup
    const previewBar = page.getByTestId('theme-preview-bar')
    await previewBar.getByRole('combobox', { name: 'Color palette' }).click()
    await page.getByRole('option', { name: 'Forest', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'forest')

    // Toast
    await previewBar.getByRole('button', { name: 'Toast', exact: true }).click()
    await expect(page.locator('[data-sonner-toast]')).toBeVisible()
    await expect(page.getByText('Workspace synced')).toBeVisible()
    // Sonner's stylesheet ships as a same-origin file, not an inline <style>
    await expect(page.locator('[data-sonner-toaster]')).toHaveCSS(
      'position',
      'fixed',
    )

    await flushConsole(page)
    expect(reports).toEqual([])
  })
}

test('blocks and reports a request to an origin missing from connect-src', async ({
  page,
}) => {
  const reports = await collectCspReports(page)
  await page.goto('/')
  await expect(page.getByRole('main')).toBeVisible()
  await expectEnforcedPolicy(page)

  const outcome = await page.evaluate(() =>
    fetch('https://csp-canary.invalid/ping').then(
      () => 'allowed',
      () => 'blocked',
    ),
  )
  expect(outcome).toBe('blocked')

  await flushConsole(page)
  expect(
    reports.filter((report) => report.startsWith(violationPrefix)),
  ).toEqual([
    expect.stringContaining('connect-src blocked https://csp-canary.invalid'),
  ])
})
