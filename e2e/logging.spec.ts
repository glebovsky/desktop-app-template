import { type ConsoleMessage, expect, type Page, test } from '@playwright/test'

function collectConsoleErrors(page: Page, marker: string): ConsoleMessage[] {
  const messages: ConsoleMessage[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes(marker)) {
      messages.push(message)
    }
  })
  return messages
}

test('logs one console error entry for an uncaught window error', async ({
  page,
}) => {
  const marker = 'e2e uncaught window error'
  const entries = collectConsoleErrors(page, marker)
  const pageErrors: Error[] = []
  page.on('pageerror', (error) => pageErrors.push(error))

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  await page.evaluate((message) => {
    setTimeout(() => {
      throw new Error(message)
    }, 0)
  }, marker)

  await expect.poll(() => entries.length).toBe(1)
  await expect.poll(() => pageErrors.length).toBe(1)
  expect(entries[0].text()).toContain(marker)
  // The entry is logged once, and the app keeps running.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(entries).toHaveLength(1)
})

test('logs one console error entry for an unhandled promise rejection', async ({
  page,
}) => {
  const marker = 'e2e unhandled rejection'
  const entries = collectConsoleErrors(page, marker)

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  await page.evaluate((message) => {
    void Promise.reject(new Error(message))
  }, marker)

  await expect.poll(() => entries.length).toBe(1)
  expect(entries[0].text()).toContain(marker)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(entries).toHaveLength(1)
})
