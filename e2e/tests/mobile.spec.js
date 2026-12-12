import { expect, test } from '@playwright/test'
import { getGlobalTokens } from '../support/globalAuth.js'
import { installSession } from '../support/session.js'

test('mobile login screenshot', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/mobile-01-login.png', fullPage: true })
})

test('mobile catalog and cashier screenshots', async ({ context, page }) => {
  const tokens = await getGlobalTokens()
  await page.goto('/login')
  await page.evaluate((token) => sessionStorage.setItem('koperasi_token', token), tokens.member)
  await page.goto('/catalog')
  await expect(page.getByRole('heading', { name: 'Keranjang' })).toBeVisible()
  await expect(page.locator('.catalog-card').first()).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/mobile-02-catalog.png', fullPage: true })

  await page.evaluate((token) => sessionStorage.setItem('koperasi_token', token), tokens.cashier)
  await page.goto('/pos')
  await expect(page.getByRole('heading', { name: 'Keranjang' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/mobile-03-pos.png', fullPage: true })
})
