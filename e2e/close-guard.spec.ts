import { expect, test } from '@playwright/test'

test('fires beforeunload dialog only while Simulate unsaved changes is enabled', async ({
  page,
}) => {
  await page.goto('/design-system/components')

  const unsavedSwitch = page.getByRole('switch', {
    name: 'Simulate unsaved changes',
  })
  await expect(unsavedSwitch).toBeVisible()
  await expect(unsavedSwitch).toHaveAttribute('aria-checked', 'false')

  await unsavedSwitch.click()
  await expect(unsavedSwitch).toHaveAttribute('aria-checked', 'true')

  const dialogPromise = page.waitForEvent('dialog')
  const triggerNavigation = page.evaluate(() => {
    const browserGlobal = globalThis as unknown as {
      location: { href: string }
    }
    browserGlobal.location.href = '/'
  })

  const dialog = await dialogPromise
  expect(dialog.type()).toBe('beforeunload')
  await dialog.dismiss()
  await triggerNavigation

  await expect(page).toHaveURL(/\/design-system\/components$/)
  await expect(unsavedSwitch).toHaveAttribute('aria-checked', 'true')

  await unsavedSwitch.click()
  await expect(unsavedSwitch).toHaveAttribute('aria-checked', 'false')

  const unexpectedDialogs: string[] = []
  page.on('dialog', (unexpected) => {
    unexpectedDialogs.push(unexpected.type())
    void unexpected.dismiss()
  })

  await page.goto('/')
  await expect(page).toHaveURL(/\/$/)
  expect(unexpectedDialogs).toEqual([])
})
