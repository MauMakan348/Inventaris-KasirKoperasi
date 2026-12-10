import { expect, test } from '@playwright/test'
import { login } from '../support/api.js'
import { installSession } from '../support/session.js'

test.describe('member meadow', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('renders only for members and animates horse states', async ({ context, page }) => {
    const password = process.env.E2E_PASSWORD
    if (!password) throw new Error('E2E_PASSWORD wajib diisi')

    const member = await login('member2@example.test', password)
    const cashier = await login('cashier2@example.test', password)
    const admin = await login('admin@example.test', password)

    await installSession(context, member.token)
    await page.goto('/catalog')
    const meadow = page.locator('[data-meadow]')
    await expect(meadow).toHaveAttribute('aria-hidden', 'true')
    await expect(meadow).toHaveCSS('pointer-events', 'none')
    await expect(meadow.locator('[data-horse]')).toHaveCount(13)
    await expect(meadow.locator('[data-horse]').first()).toHaveAttribute('data-state', 'idle')
    await expect(meadow.locator('[data-horse][data-state="walk"]')).toHaveCount(0)

    await expect
      .poll(() => meadow.locator('[data-horse][data-state="walk"]').count(), { timeout: 15_000 })
      .toBeGreaterThan(0)
    await expect
      .poll(() => meadow.locator('[data-horse][data-state="idle"]').count(), { timeout: 2_000 })
      .toBeGreaterThan(0)

    await expect
      .poll(
        () =>
          meadow.locator('[data-horse][data-state="walk"]').evaluateAll((horses) =>
            horses.findIndex((horse) => Number(horse.dataset.hopCount) >= 3),
          ),
        { timeout: 15_000 },
      )
      .toBeGreaterThanOrEqual(0)
    const walkingIndex = await meadow.locator('[data-horse][data-state="walk"]').evaluateAll((horses) =>
      horses.findIndex((horse) => Number(horse.dataset.hopCount) >= 3),
    )
    const walkingHorse = meadow.locator('[data-horse][data-state="walk"]').nth(walkingIndex)
    const walkingHandle = await walkingHorse.elementHandle()
    expect(walkingHandle).not.toBeNull()
    const start = await walkingHandle.evaluate((horse) => {
      const match = horse.style.transform.match(/translate3d\(([-\d.]+)px, ([-\d.]+)px.*scale\(([-\d.]+)\)/)
      return {
        scale: Number(match?.[3]),
        height: Number.parseFloat(getComputedStyle(horse).getPropertyValue('--horse-height')),
        hopCount: Number(horse.dataset.hopCount),
        hopMs: Number(horse.dataset.hopMs),
        hopDistance: Number(horse.dataset.hopDistance),
      }
    })
    expect(start.hopCount).toBeGreaterThanOrEqual(2)
    expect(start.hopMs).toBeGreaterThanOrEqual(220)
    expect(start.hopMs).toBeLessThanOrEqual(320)
    await expect.poll(() => walkingHandle.evaluate((horse) => horse.dataset.state), { timeout: 5_000 }).toBe('idle')
    const displayedHeight = start.height * start.scale
    expect(start.hopDistance / start.hopCount / displayedHeight).toBeGreaterThan(0.3)
    expect(start.hopDistance / start.hopCount / displayedHeight).toBeLessThan(0.5)
    const stopped = await walkingHandle.evaluate((horse) => horse.style.transform)
    await page.waitForTimeout(300)
    await expect.poll(() => walkingHandle.evaluate((horse) => horse.style.transform)).toBe(stopped)

    await page.screenshot({ path: '../evidence/screenshots/19-member-meadow.png', fullPage: true })

    await installSession(context, cashier.token)
    await page.goto('/pos')
    await expect(page.locator('[data-meadow]')).toHaveCount(0)

    await installSession(context, admin.token)
    await page.goto('/admin/items')
    await expect(page.locator('[data-meadow]')).toHaveCount(0)
  })

  test('runs one salto at a time and leaves reduced motion still', async ({ context, page }) => {
    const password = process.env.E2E_PASSWORD
    if (!password) throw new Error('E2E_PASSWORD wajib diisi')

    const member = await login('member2@example.test', password)
    await installSession(context, member.token)
    await page.goto('/catalog')
    const meadow = page.locator('[data-meadow]')
    await expect(meadow.locator('[data-horse][data-state="salto"]')).toHaveCount(0)

    await expect
      .poll(() => meadow.locator('[data-horse][data-state="salto"]').count(), { timeout: 7_000 })
      .toBe(1)
    const salto = meadow.locator('[data-horse][data-state="salto"]')
    const saltoHandle = await salto.elementHandle()
    expect(saltoHandle).not.toBeNull()
    const startTransform = await saltoHandle.evaluate((horse) => horse.style.transform)
    await page.waitForTimeout(300)
    const midTransform = await saltoHandle.evaluate((horse) => horse.style.transform)
    const startX = Number(startTransform.match(/translate3d\(([-\d.]+)px/)?.[1])
    const midX = Number(midTransform.match(/translate3d\(([-\d.]+)px/)?.[1])
    expect(Math.abs(midX - startX)).toBeLessThan(0.01)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    const reducedMeadow = page.locator('[data-meadow]')
    await expect(reducedMeadow.locator('[data-horse]')).toHaveCount(13)
    const initial = await reducedMeadow.locator('[data-horse]').evaluateAll((horses) =>
      horses.map((horse) => `${horse.dataset.state}:${horse.dataset.facing}:${horse.style.transform}`),
    )
    await page.waitForTimeout(1000)
    const later = await reducedMeadow.locator('[data-horse]').evaluateAll((horses) =>
      horses.map((horse) => `${horse.dataset.state}:${horse.dataset.facing}:${horse.style.transform}`),
    )
    expect(later).toEqual(initial)
    await expect(reducedMeadow.locator('[data-horse][data-state="salto"]')).toHaveCount(0)
  })
})
