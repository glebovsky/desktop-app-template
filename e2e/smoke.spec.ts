import { expect, test } from '@playwright/test'

test('boots, navigates Design System & Settings, switches theme & palette, opens Command Palette, and toggles sidebar', async ({
  page,
}) => {
  await page.goto('/')

  const homeHeading = page.getByRole('heading', { level: 1 })
  await expect(homeHeading).toBeVisible()
  await expect(homeHeading).toHaveText(/^Welcome to .+$/)

  // Navigate to Design System -> Foundations
  await page.getByRole('link', { name: 'Foundations' }).click()
  await expect(page).toHaveURL(/\/design-system\/?$/)
  await expect(
    page.getByRole('heading', { name: 'Foundations & Visual Tokens' }),
  ).toBeVisible()

  // Navigate to Design System -> Components Gallery
  await page.getByRole('link', { name: 'Components' }).click()
  await expect(page).toHaveURL(/\/design-system\/components$/)
  await expect(
    page.getByRole('heading', { name: 'Composed App Preview' }),
  ).toBeVisible()
  await expect(page.getByTestId('gallery-card-activity')).toBeVisible()
  await expect(page.getByTestId('gallery-card-navigation')).toBeVisible()

  // Switch palette & mode live from the Design System preview bar
  await page.getByRole('button', { name: 'Dusk' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'dusk')
  await page.getByRole('button', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)

  // Navigate to Settings via sidebar link
  await page.getByRole('link', { name: 'Settings' }).click()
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
  const sidebar = page.locator('[data-slot="sidebar"]').first()
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  await page.keyboard.press(`${primaryModifier}+b`)
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')

  // Unknown top-level and nested routes render NotFoundPage with Not Found breadcrumb and no active sidebar item
  for (const unknownPath of ['/does-not-exist', '/settings/does-not-exist']) {
    await page.goto(unknownPath)
    await expect(page.getByTestId('not-found-page')).toBeVisible()
    await expect(page.getByText('Page not found')).toBeVisible()
    await expect(
      page
        .getByTestId('app-shell-header')
        .locator('[data-slot="breadcrumb-page"]'),
    ).toHaveText('Not Found')
    await expect(
      page.locator(
        '[data-sidebar="menu-button"][data-active], [data-sidebar="menu-sub-button"][data-active]',
      ),
    ).toHaveCount(0)
  }
})
