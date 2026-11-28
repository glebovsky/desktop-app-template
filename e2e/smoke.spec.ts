import { expect, test } from '@playwright/test'

test('boots, navigates Home -> Settings, switches theme & palette, opens Command Palette, and toggles sidebar', async ({
  page,
}) => {
  await page.goto('/')

  await expect(
    page.getByRole('heading', { name: /Welcome to Desktop App/i }),
  ).toBeVisible()

  // Navigate Home -> Settings via sidebar link
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()

  // Switch color palette to Forest
  await page.getByRole('combobox', { name: 'Color theme' }).click()
  await page.getByRole('option', { name: 'Forest' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'forest')

  // Switch mode to Dark
  await page.getByRole('combobox', { name: 'Mode' }).click()
  await page.getByRole('option', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)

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
  const sidebar = page.locator('[data-slot="sidebar"]').first()
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
})
