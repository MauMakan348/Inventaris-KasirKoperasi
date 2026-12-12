import { expect, test } from '@playwright/test'
import { register } from '../support/api.js'

test.use({
  reducedMotion: 'no-preference',
  launchOptions: { args: ['--use-gl=swiftshader'] },
})

test.describe('login 3D scene', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    testInfo._sceneErrors = errors
  })

  test.afterEach(async ({}, testInfo) => {
    expect(testInfo._sceneErrors || []).toEqual([])
  })

  test('shows scene, keeps form left, and logs in', async ({ page }) => {
    const password = process.env.E2E_PASSWORD
    if (!password) throw new Error('E2E_PASSWORD wajib diisi')
    const email = `e2e-login-scene-webgl-${Date.now()}@example.test`
    await register('Login Scene WebGL E2E', email, password)
    await page.goto('/login')
    const scene = page.locator('[data-scene]')
    const form = page.locator('.auth-card')
    await expect(scene).toHaveAttribute('data-scene', /^(webgl|fallback)$/)
    await expect(scene.locator('canvas')).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()

    const sceneBox = await scene.boundingBox()
    const formBox = await form.boundingBox()
    expect(formBox.x + formBox.width / 2).toBeLessThan(sceneBox.x + sceneBox.width / 2)
    await page.screenshot({ path: '../evidence/screenshots/login-3d-18a.png', fullPage: true })

    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Masuk' }).click()
    await expect(page).toHaveURL(/\/catalog$/)
  })

  test('falls back without WebGL and keeps login usable', async ({ page }) => {
    const password = process.env.E2E_PASSWORD
    if (!password) throw new Error('E2E_PASSWORD wajib diisi')
    const email = `e2e-login-scene-fallback-${Date.now()}@example.test`
    await register('Login Scene Fallback E2E', email, password)
    await page.addInitScript(() => {
      const originalGetContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function getContext(type, ...args) {
        if (type === 'webgl' || type === 'webgl2') return null
        return originalGetContext.call(this, type, ...args)
      }
    })
    await page.goto('/login')
    await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene', 'fallback')

    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Masuk' }).click()
    await expect(page).toHaveURL(/\/catalog$/)
  })
})
