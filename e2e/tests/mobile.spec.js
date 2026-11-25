import { expect, test } from '@playwright/test'
import { login } from '../support/api.js'
import { installSession } from '../support/session.js'

test('mobile login screenshot', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/mobile-01-login.png', fullPage: true })
})

test('mobile catalog and cashier screenshots', async ({ context, page }) => {
  const password = process.env.E2E_PASSWORD
  const member = await login('member2@example.test', password)
  await installSession(context, member.token)
  await page.goto('/catalog')
  await expect(page.getByRole('heading', { name: 'Keranjang' })).toBeVisible()
  await expect(page.locator('.catalog-card').first()).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/mobile-02-catalog.png', fullPage: true })

  const cashier = await login('cashier2@example.test', password)
  await context.addInitScript(
    ({ key, value }) => sessionStorage.setItem(key, value),
    { key: 'koperasi_token', value: cashier.token },
  )
  await page.goto('/pos')
  await expect(page.getByRole('heading', { name: 'Keranjang' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/mobile-03-pos.png', fullPage: true })
})
