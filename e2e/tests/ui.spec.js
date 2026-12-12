import { expect, test } from '@playwright/test'
import {
  checkout,
  createItem,
  deleteItem,
  deleteItemImage,
  getItem,
  getOrder,
  listItems,
  listMovements,
  listOrders,
  opname,
  register,
  report,
  restock,
  uniqueSku,
  updateItem,
} from '../support/api.js'
import { getGlobalTokens } from '../support/globalAuth.js'
import { installSession } from '../support/session.js'

// 1x1 PNG. The E2E upload only needs a real image payload, not a large file.
const PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

const password = process.env.E2E_PASSWORD
let tokens
let adminItem
const uploadedImageItemIds = []

function businessToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

test.beforeAll(async ({ request }) => {
  if (!password) throw new Error('E2E_PASSWORD wajib diisi')
  tokens = await getGlobalTokens()
  adminItem = await createItem(tokens.admin, {
    sku: uniqueSku('screens'),
    name: 'Rumput Gajah E2E',
    price: 15000,
    stock: 25,
  })
})

test.beforeEach(async ({ page }, testInfo) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && /CORS|Access-Control/i.test(message.text())) errors.push(message.text())
  })
  testInfo._browserErrors = errors
})

test.afterEach(async ({}, testInfo) => {
  expect(testInfo._browserErrors || []).toEqual([])
})

test.afterAll(async () => {
  if (!tokens?.admin) {
    return
  }

  for (const id of uploadedImageItemIds) {
    await deleteItemImage(tokens.admin, id).catch(() => {})
  }
})

async function openAs(context, page, role, path) {
  await installSession(context, tokens[role])
  await page.goto(path)
  await expect(page.locator('main')).toBeVisible()
}

async function addItem(page, name) {
  await page.getByRole('button', { name: 'Tambah' }).filter({ has: page.locator('..') }).first().click()
  await expect(page.getByRole('heading', { name: 'Keranjang' })).toBeVisible()
  await expect(page.getByText(name, { exact: true }).last()).toBeVisible()
}

test('brand, theme, single login and generic login error', async ({ page }) => {
  await page.goto('/login')
  await expect(page).toHaveTitle(/Kudakan Koperasi/)
  await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Daftar sebagai anggota' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/01-login.png', fullPage: true })

  for (const role of ['member', 'cashier', 'admin']) {
    await page.goto(`/login/${role}?next=%2Forders`)
    await expect(page).toHaveURL(/\/login\?next=%2Forders$/)
    await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()
  }

  const primary = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--primary').trim())
  expect(primary).toBe('#b91c1c')

  await page.getByLabel('Email').fill(`nobody-${Date.now()}@example.test`)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Masuk' }).click()
  await expect(page.getByRole('alert')).toContainText('Gagal:')
  await expect(page.getByRole('alert')).toContainText('Email atau password salah.')
  const alertBackground = await page.getByRole('alert').evaluate((node) => getComputedStyle(node).backgroundColor)
  const buttonBackground = await page.getByRole('button', { name: 'Masuk' }).evaluate((node) => getComputedStyle(node).backgroundColor)
  expect(alertBackground).not.toBe(buttonBackground)
})

test('two tabs keep separate accounts active', async ({ context, page }) => {
  const email = `e2e-two-tabs-${Date.now()}@example.test`
  await register('Anggota Dua Tab E2E', email, password)
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Masuk' }).click()
  await expect(page).toHaveURL(/\/catalog$/)

  const second = await context.newPage()
  await second.goto('/login')
  await second.evaluate((token) => sessionStorage.setItem('koperasi_token', token), tokens.admin)
  await second.goto('/admin/items')
  await expect(second).toHaveURL(/\/admin\/items$/)

  await page.reload()
  await expect(page).toHaveURL(/\/catalog$/)
  await second.reload()
  await expect(second).toHaveURL(/\/admin\/items$/)

  const firstToken = await page.evaluate(() => sessionStorage.getItem('koperasi_token'))
  const secondToken = await second.evaluate(() => sessionStorage.getItem('koperasi_token'))
  expect(firstToken).not.toBe(secondToken)
})

test('expired session redirects to login with next', async ({ context, page }) => {
  await installSession(context, 'invalid-token')
  await page.goto('/orders')
  await expect(page).toHaveURL(/\/login\?next=%2Forders$/)
  await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()
})

test('cashier session reload, logout and access guard', async ({ context, page }) => {
  await page.goto('/login')
  await page.evaluate((token) => sessionStorage.setItem('koperasi_token', token), tokens.cashier)
  await page.goto('/pos')
  await expect(page).toHaveURL(/\/pos$/)
  await page.reload()
  await expect(page.getByRole('link', { name: 'Kasir' })).toBeVisible()
  await page.goto('/admin/items')
  await expect(page.getByRole('heading', { name: 'Anda tidak memiliki akses' })).toBeVisible()
  let logoutRequests = 0
  await page.route('**/api/auth/logout', async (route) => {
    logoutRequests += 1
    await route.fulfill({ status: 204, body: '' })
  })
  await page.getByRole('button', { name: 'Keluar' }).click()
  expect(logoutRequests).toBe(1)
  await page.goto('/pos')
  await expect(page).toHaveURL(/\/login/)
  expect(context).toBeTruthy()
})

test('member registration and catalog', async ({ page }) => {
  const email = `e2e-${Date.now()}@example.test`
  await page.goto('/register')
  await page.getByLabel('Nama lengkap').fill('Anggota E2E')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Daftar' }).click()
  await expect(page).toHaveURL(/\/catalog$/)
  await expect(page.getByText('Pembayaran dicatat sebagai transfer.')).toBeVisible()
})

test('admin item, duplicate, edit, stock movements and report', async ({ context, page }) => {
  const today = businessToday()
  const beforeReport = await report(tokens.admin, today, today)
  await checkout(tokens.cashier, [{ item_id: adminItem.id, quantity: 1 }], 'TRANSFER')
  await checkout(tokens.cashier, [{ item_id: adminItem.id, quantity: 1 }], 'TRANSFER')
  const afterReport = await report(tokens.admin, today, today)
  expect(afterReport.total_orders - beforeReport.total_orders).toBe(2)
  expect(afterReport.total_revenue - beforeReport.total_revenue).toBe(adminItem.price * 2)
  await openAs(context, page, 'admin', '/admin/items')
  await page.screenshot({ path: '../evidence/screenshots/02-admin-items.png', fullPage: true })
  await page.getByRole('button', { name: 'Tambah Barang' }).click()
  const item = { sku: uniqueSku('admin'), name: 'Sikat Kuda E2E', price: 35000, stock: 10 }
  await page.getByLabel('SKU').fill(item.sku)
  await page.getByLabel('Nama').fill(item.name)
  await page.getByLabel('Harga').fill(String(item.price))
  await page.getByLabel('Stok awal').fill(String(item.stock))
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText(item.name, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Tambah Barang' }).click()
  await page.getByLabel('SKU').fill(item.sku)
  await page.getByLabel('Nama').fill('Duplikat')
  await page.getByLabel('Harga').fill('1')
  await page.getByLabel('Stok awal').fill('1')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.locator('#item-sku').locator('..')).toContainText(/sudah digunakan|unique/i)
  await page.getByRole('button', { name: 'Batal' }).click()
  await page.locator('tr').filter({ hasText: item.name }).getByRole('button', { name: 'Ubah' }).click()
  await expect(page.getByLabel('Stok')).toHaveValue('10')
  await page.getByLabel('Nama').fill('Sikat Kuda E2E Diubah')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await page.getByRole('link', { name: 'Stok' }).click()
  await page.getByLabel('Jumlah masuk').fill('5')
  await page.getByRole('button', { name: 'Simpan Restock' }).click()
  await expect(page.getByRole('status')).toContainText('Restock berhasil')
  await page.getByLabel('Stok fisik').fill('20')
   await page.getByRole('button', { name: 'Simpan Opname' }).click()
   await expect(page.getByRole('dialog')).toBeVisible()
   await page.getByRole('dialog').getByRole('button', { name: 'Simpan opname' }).click()
  await expect(page.getByText('Stock opname berhasil.', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Stock Opname' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/03-admin-stock-movements.png', fullPage: true })
  await page.getByLabel('Stok fisik').fill('20')
   await page.getByRole('button', { name: 'Simpan Opname' }).click()
   await expect(page.getByRole('dialog')).toBeVisible()
   await page.getByRole('dialog').getByRole('button', { name: 'Simpan opname' }).click()
  await expect(page.getByText('Stok sudah sesuai, tidak ada perubahan.', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Laporan' }).click()
  await page.getByRole('button', { name: 'Tampilkan' }).click()
  await expect(page.getByRole('heading', { name: 'Laporan Penjualan' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/04-admin-report.png', fullPage: true })
})

test('admin item form scrolls and focuses for long lists without shifting visible form', async ({ context, page }) => {
  await page.setViewportSize({ width: 1024, height: 1200 })
  await openAs(context, page, 'admin', '/admin/items')
  const formPanel = page.locator('.item-form-panel')

  await page.evaluate(() => window.scrollTo(0, 0))
  const topBeforeCreate = await page.evaluate(() => window.scrollY)
  await page.getByRole('button', { name: 'Tambah Barang' }).click()
  await expect(formPanel).toBeVisible()
  await expect(page.getByLabel('SKU')).toBeFocused()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(topBeforeCreate)
  await page.getByRole('button', { name: 'Batal' }).click()

  const items = await Promise.all(
    Array.from({ length: 18 }, (_, index) =>
      createItem(tokens.admin, {
        sku: uniqueSku(`scroll-${index}`),
        name: `ZZZ Scroll E2E ${String(index).padStart(2, '0')}`,
        price: 9000 + index,
        stock: 1,
      }),
    ),
  )
  const target = items.at(-1)

  await page.reload()
  const targetRow = page.locator('tr').filter({ hasText: target.name })
  await expect(targetRow).toBeVisible()
  await targetRow.scrollIntoViewIfNeeded()
  await targetRow.getByRole('button', { name: 'Ubah' }).click()

  await expect.poll(async () => {
    const bounds = await formPanel.boundingBox()
    return Boolean(bounds && bounds.y >= 0 && bounds.y + bounds.height <= 1200)
  }).toBe(true)
  await expect(page.getByLabel('SKU')).toBeFocused()
  await expect(page.getByLabel('SKU')).toHaveValue(target.sku)
  await expect(page.getByLabel('Nama')).toHaveValue(target.name)
})

test('admin bouncing backdrop is permanent and accessible', async ({ context, page }) => {
  await openAs(context, page, 'admin', '/admin/items')
  await expect(page.locator('.bouncing-backdrop')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.reload()
  const backdrop = page.locator('.bouncing-backdrop')
  const image = backdrop.locator('img')

  await expect(backdrop).toHaveAttribute('aria-hidden', 'true')
  await expect(backdrop).toHaveCSS('pointer-events', 'none')
  await expect(image).toHaveAttribute('alt', '')
  await expect(image).toHaveAttribute('data-gif-index', /^\d+$/)
  await page.screenshot({ path: '../evidence/screenshots/18-admin-bouncing-backdrop.png', fullPage: true })

  const initialTransform = await image.getAttribute('style')
  await expect
    .poll(() => image.getAttribute('style'), { timeout: 3000 })
    .not.toBe(initialTransform)

  await page.setViewportSize({ width: 320, height: 320 })
  const initialGifIndex = await image.getAttribute('data-gif-index')
  await expect
    .poll(() => image.getAttribute('data-gif-index'), { timeout: 5000 })
    .not.toBe(initialGifIndex)

  await page.getByRole('link', { name: 'Stok' }).click()
  await expect(page.getByRole('heading', { name: 'Stok Barang' })).toBeVisible()

  await page.goto('/admin/items')
  const dialogItem = await createItem(tokens.admin, {
    sku: uniqueSku('dialog'),
    name: 'Barang Dialog E2E',
    price: 9000,
    stock: 0,
  })
  await page.reload()
  await page.locator('tr').filter({ hasText: dialogItem.name }).getByRole('button', { name: 'Hapus' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  const dialogZIndex = await dialog.evaluate((element) => Number(getComputedStyle(element).zIndex))
  const backdropZIndex = await backdrop.evaluate((element) => Number(getComputedStyle(element).zIndex))
  expect(dialogZIndex).toBeGreaterThan(backdropZIndex)

  await openAs(context, page, 'cashier', '/pos')
  await expect(page.locator('.bouncing-backdrop')).toHaveCount(0)
  await openAs(context, page, 'member', '/catalog')
  await expect(page.locator('.bouncing-backdrop')).toHaveCount(0)
})

test('admin archives an empty item but rejects one with stock', async ({ context, page }) => {
  const sold = await createItem(tokens.admin, {
    sku: uniqueSku('del'),
    name: 'Barang Arsip E2E',
    price: 9000,
    stock: 1,
  })
  const order = await checkout(tokens.member, [{ item_id: sold.id, quantity: 1 }], 'TRANSFER')
  const stocked = await createItem(tokens.admin, {
    sku: uniqueSku('del'),
    name: 'Barang Berstok E2E',
    price: 9000,
    stock: 2,
  })
  const searchableByName = await createItem(tokens.admin, {
    sku: uniqueSku('search-name'),
    name: 'Alfalfa Premium E2E',
    price: 7000,
    stock: 7,
  })
  const searchableBySku = await createItem(tokens.admin, {
    sku: uniqueSku('search-sku'),
    name: 'Pakan Khusus E2E',
    price: 8000,
    stock: 8,
  })

  await openAs(context, page, 'admin', '/admin/items')

   let deleteRequests = 0
   page.on('request', (request) => {
     if (request.method() === 'DELETE' && request.url().endsWith(`/api/items/${stocked.id}`)) {
       deleteRequests += 1
     }
   })

   await page.locator('tr').filter({ hasText: stocked.name }).getByRole('button', { name: 'Hapus' }).click()
   await expect(page.getByRole('dialog')).toContainText(stocked.name)
   await expect(page.getByRole('dialog').getByRole('button', { name: 'Batal' })).toBeFocused()
   await page.keyboard.press('Escape')
   await expect(page.getByRole('dialog')).toBeHidden()
   expect(deleteRequests).toBe(0)
   await expect(page.locator('tr').filter({ hasText: stocked.name })).toBeVisible()

   await page.locator('tr').filter({ hasText: stocked.name }).getByRole('button', { name: 'Hapus' }).click()
   await page.getByRole('dialog').getByRole('button', { name: 'Hapus barang' }).click()
   await expect(page.getByRole('alert')).toContainText('masih memiliki stok')
   await expect(page.getByRole('link', { name: 'Buka menu Stok' })).toBeVisible()
   expect(deleteRequests).toBe(1)
   const blockedBox = await page.getByRole('alert').boundingBox()
   expect(blockedBox?.y).toBeGreaterThanOrEqual(0)
   expect(blockedBox?.y).toBeLessThan(768)
   await expect(page.locator('tr').filter({ hasText: stocked.name })).toBeVisible()
   await page.screenshot({ path: '../evidence/screenshots/16-admin-delete-blocked.png', fullPage: true })

   const stockLink = page.getByRole('link', { name: 'Buka menu Stok' })
   await stockLink.scrollIntoViewIfNeeded()
   await stockLink.evaluate((link) => link.click())
   await expect(page).toHaveURL(new RegExp(`/admin/stock\\?item=${stocked.id}$`))
    const itemSearch = page.getByRole('combobox', { name: 'Pilih barang' })
    await expect(itemSearch).toHaveValue(stocked.name)
    await expect(page.getByText(`Stok saat ini: ${stocked.stock}`)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Restock' })).toBeVisible()
    await expect(page.locator('#opname-actual')).toHaveValue('')
    await expect(page.locator('#opname-actual')).toBeFocused()

    await itemSearch.fill('alfalfa')
    await expect(page.getByRole('option')).toHaveCount(1)
    await expect(page.getByRole('option')).toContainText(searchableByName.name)
    await expect(page.getByRole('option')).toContainText(searchableByName.sku)
    await expect(page.getByRole('option')).toContainText(`Stok: ${searchableByName.stock}`)

    await itemSearch.fill(searchableBySku.sku.slice(4))
    await expect(page.getByRole('option')).toHaveCount(1)
    await expect(page.getByRole('option')).toContainText(searchableBySku.name)

    await itemSearch.fill('tidak-ada-uji')
    await expect(page.getByRole('status')).toContainText('Barang tidak ditemukan')

    await page.getByRole('button', { name: 'Hapus isian pencarian barang' }).click()
    await expect(itemSearch).toHaveValue('')
    await expect(page.getByRole('option').filter({ hasText: searchableByName.name })).toBeVisible()
    await expect(page.getByRole('option').filter({ hasText: searchableBySku.name })).toBeVisible()

    await page.getByLabel('Jumlah masuk').fill('5')
    await page.getByLabel('Stok fisik').fill('5')
    await itemSearch.fill('Alfalfa')
    await itemSearch.press('ArrowDown')
    await itemSearch.press('Enter')
    await expect(itemSearch).toHaveValue(searchableByName.name)
    await expect(page.getByText(`Stok saat ini: ${searchableByName.stock}`)).toBeVisible()
    await expect(page.getByRole('cell', { name: 'Restock' })).toBeVisible()
    await expect(page.getByLabel('Jumlah masuk')).toHaveValue('')
    await expect(page.getByLabel('Stok fisik')).toHaveValue('')

    await page.reload()
    await expect(itemSearch).toHaveValue(searchableByName.name)
    await expect(page.locator('#opname-actual')).toBeFocused()

    await page.goBack()
    await expect(page).toHaveURL(/\/admin\/items$/)
    await page.goForward()
    await expect(page).toHaveURL(new RegExp(`/admin/stock\\?item=${searchableByName.id}$`))
    await expect(itemSearch).toHaveValue(searchableByName.name)

    await page.goto('/admin/stock?item=not-an-id')
    await expect(page.getByRole('heading', { name: 'Stok Barang' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Pilih barang' })).toBeVisible()
   await expect(page.locator('.alert-error')).toHaveCount(0)

   await page.goto('/admin/items')
   await page.locator('tr').filter({ hasText: sold.name }).getByRole('button', { name: 'Hapus' }).click()
   await expect(page.getByRole('dialog')).toContainText(sold.name)
   await page.getByRole('dialog').getByRole('button', { name: 'Hapus barang' }).click()
   await expect(page.getByRole('status')).toContainText('Barang berhasil dihapus.')
   await expect(page.locator('tr').filter({ hasText: sold.name })).toHaveCount(0)
   const successBox = await page.getByRole('status').boundingBox()
   expect(successBox?.y).toBeGreaterThanOrEqual(0)
   expect(successBox?.y).toBeLessThan(768)
  await page.screenshot({ path: '../evidence/screenshots/17-admin-delete-success.png', fullPage: true })

  expect((await listItems(tokens.admin)).some((item) => item.id === sold.id)).toBe(false)
  await expect(getItem(tokens.admin, sold.id)).rejects.toMatchObject({ status: 404 })

  await openAs(context, page, 'member', '/catalog')
  await expect(page.locator('.item-card').filter({ hasText: sold.name })).toHaveCount(0)

  await openAs(context, page, 'cashier', '/pos')
  await expect(page.locator('.item-card').filter({ hasText: sold.name })).toHaveCount(0)

  await openAs(context, page, 'member', `/orders/${order.id}`)
  await expect(page.getByRole('heading', { name: 'Kudakan Koperasi' })).toBeVisible()
  await expect(page.locator('main')).toContainText(sold.name)
})

test('cashier checkout, receipt and print emulation', async ({ context, page }) => {
  const item = await createItem(tokens.admin, { sku: uniqueSku('cash'), name: 'Pakan Kasir E2E', price: 12000, stock: 5 })
  await openAs(context, page, 'cashier', '/pos')
  await page.screenshot({ path: '../evidence/screenshots/05-pos-cart.png', fullPage: true })
  await page.locator('.item-card').filter({ hasText: item.name }).getByRole('button', { name: 'Tambah' }).click()
  const amountPaid = page.getByLabel('Uang dibayar')
  await amountPaid.press('ArrowUp')
  await expect(amountPaid).toHaveValue('1000')
  await amountPaid.press('ArrowUp')
  await expect(amountPaid).toHaveValue('2000')
  await amountPaid.press('ArrowDown')
  await expect(amountPaid).toHaveValue('1000')
  await amountPaid.fill('0')
  await amountPaid.press('ArrowDown')
  await expect(amountPaid).toHaveValue('0')
  await amountPaid.fill('15500')
  await expect(amountPaid).toHaveValue('15500')
  await amountPaid.press('ArrowUp')
  await expect(amountPaid).toHaveValue('16000')
  await amountPaid.fill('15500')
  let checkoutPayload
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/orders')) {
      checkoutPayload = request.postDataJSON()
    }
  })
  await page.getByRole('button', { name: 'Checkout' }).click()
  await expect(page.getByRole('heading', { name: 'Transaksi berhasil' })).toBeVisible()
  await expect(page.locator('.checkout-success')).toContainText(/Rp\s*12\.000/)
  await expect(page.locator('.checkout-success')).toContainText(/Rp\s*3\.500/)
  expect(checkoutPayload.amount_paid).toBe(15500)
  await page.screenshot({ path: '../evidence/screenshots/06-pos-success.png', fullPage: true })
  await page.getByRole('link', { name: 'Lihat Struk' }).click()
  await expect(page.getByRole('heading', { name: 'Kudakan Koperasi' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/08-receipt.png', fullPage: true })
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.receipt-toolbar')).toBeHidden()
  await page.screenshot({ path: '../evidence/screenshots/09-receipt-print-emulation.png', fullPage: true })
  expect(item).toBeTruthy()
})

test('cashier shortage keeps cart and reports all short items', async ({ context, page }) => {
  const x = await createItem(tokens.admin, { sku: uniqueSku('short-x'), name: 'Stok Pendek X', price: 1000, stock: 1 })
  const y = await createItem(tokens.admin, { sku: uniqueSku('short-y'), name: 'Stok Pendek Y', price: 2000, stock: 1 })
  await openAs(context, page, 'cashier', '/pos')
  await page.locator('.item-card').filter({ hasText: x.name }).getByRole('button', { name: 'Tambah' }).click()
  await page.getByLabel(`Jumlah ${x.name}`).fill('1')
  await page.locator('.item-card').filter({ hasText: y.name }).getByRole('button', { name: 'Tambah' }).click()
  await page.getByLabel(`Jumlah ${y.name}`).fill('1')
  await checkout(tokens.member, [{ item_id: x.id, quantity: 1 }])
  await page.getByLabel('Uang dibayar').fill('10000')
  await page.getByRole('button', { name: 'Checkout' }).click()
  await expect(page.getByRole('alert')).toContainText('Gagal:')
  await expect(page.getByRole('alert')).toContainText(x.name)
  await expect(page.getByLabel(`Jumlah ${y.name}`)).toHaveValue('1')
  await page.screenshot({ path: '../evidence/screenshots/07-pos-409-shortage.png', fullPage: true })
})

test('double click sends one checkout request', async ({ context, page }) => {
  const item = await createItem(tokens.admin, { sku: uniqueSku('double'), name: 'Klik Ganda E2E', price: 5000, stock: 2 })
  const ordersBefore = (await listOrders(tokens.cashier)).length
  await openAs(context, page, 'cashier', '/pos')
  await page.locator('.item-card').filter({ hasText: item.name }).getByRole('button', { name: 'Tambah' }).click()
  await page.getByLabel('Uang dibayar').fill('5000')
  let requests = 0
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/orders')) requests += 1
  })
  await page.getByRole('button', { name: 'Checkout' }).dblclick()
  await expect(page.getByRole('heading', { name: 'Transaksi berhasil' })).toBeVisible()
  expect(requests).toBe(1)
  expect((await listOrders(tokens.cashier)).length - ordersBefore).toBe(1)
  expect(item.id).toBeTruthy()
})

test('network failure retries idempotently', async ({ context, page }) => {
  const item = await createItem(tokens.admin, { sku: uniqueSku('network'), name: 'Retry Jaringan E2E', price: 7000, stock: 2 })
  await openAs(context, page, 'cashier', '/pos')
  await page.locator('.item-card').filter({ hasText: item.name }).getByRole('button', { name: 'Tambah' }).click()
  await page.getByLabel('Uang dibayar').fill('7000')
  const keys = []
  let first = true
  await page.route('**/api/orders', async (route) => {
    keys.push(route.request().headers()['idempotency-key'])
    if (first) {
      first = false
      await route.fetch()
      await route.abort('failed')
    } else {
      await route.continue()
    }
  })
  await page.getByRole('button', { name: 'Checkout' }).click()
  await expect(page.getByRole('alert')).toContainText('Koneksi terputus')
  await page.screenshot({ path: '../evidence/screenshots/14-pos-network-error.png', fullPage: true })
  await page.getByRole('button', { name: 'Checkout' }).click()
  await expect(page.getByText('sudah tercatat sebelumnya')).toBeVisible()
  await page.unroute('**/api/orders')
  expect(keys).toHaveLength(2)
  expect(keys[0]).toBe(keys[1])
  const after = await getItem(tokens.admin, item.id)
  expect(after.stock).toBe(1)
  await page.screenshot({ path: '../evidence/screenshots/15-pos-idempotent-replay.png', fullPage: true })
})

test('member order history and private receipt', async ({ context, page }) => {
  const item = await createItem(tokens.admin, { sku: uniqueSku('member'), name: 'Pakan Member E2E', price: 9000, stock: 4 })
  const order = await checkout(tokens.cashier, [{ item_id: item.id, quantity: 1 }])
  await openAs(context, page, 'member', '/catalog')
  await page.locator('.catalog-card').filter({ hasText: item.name }).getByRole('button', { name: 'Tambah' }).click()
  await page.getByRole('button', { name: 'Pesan Sekarang' }).click()
  await expect(page.getByRole('heading', { name: 'Pesanan berhasil' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/11-member-success.png', fullPage: true })
  await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('link', { name: 'Pesanan Saya' }).click()
  await expect(page.getByRole('heading', { name: 'Pesanan Saya' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/13-orders-member.png', fullPage: true })
  await page.goto(`/orders/${order.id}`)
  await expect(page.getByRole('heading', { name: 'Transaksi tidak ditemukan' })).toBeVisible()
  expect(await getOrder(tokens.member, order.id).catch((error) => error.status)).toBe(404)
})

test('cashier history shows actor', async ({ context, page }) => {
  await openAs(context, page, 'cashier', '/orders')
  await expect(page.getByRole('heading', { name: 'Riwayat Transaksi' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Pelaku' })).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/12-orders-cashier.png', fullPage: true })
})

test('admin uploads item image and catalog cards stay square', async ({ context, page }) => {
  const sku = uniqueSku('image')
  const name = 'Kuda Bergambar E2E'
  const soldOutName = 'Kuda Stok Kosong E2E'

  await openAs(context, page, 'admin', '/admin/items')
  await page.getByRole('button', { name: 'Tambah Barang' }).click()
  await page.getByLabel('SKU').fill(sku)
  await page.getByLabel('Nama').fill(name)
  await page.getByLabel('Harga').fill('25000')
  await page.getByLabel('Stok awal').fill('3')
  await page.getByLabel(/Gambar barang/).setInputFiles({
    name: 'kuda.png',
    mimeType: 'image/png',
    buffer: PNG_BUFFER,
  })
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByRole('status')).toContainText('beserta gambarnya')

  const row = page.locator('tr').filter({ hasText: name })
  await expect(row.locator('img.item-thumbnail')).toBeVisible()
  await row.getByRole('button', { name: 'Ubah' }).click()
  await expect(page.locator('.item-image-preview img')).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/02b-admin-item-image.png', fullPage: true })
  await page.getByRole('button', { name: 'Batal' }).click()

  const item = (await listItems(tokens.admin)).find((entry) => entry.sku === sku)
  expect(item.image_url).toMatch(/^\/storage\/items\//)
  uploadedImageItemIds.push(item.id)

  await createItem(tokens.admin, {
    sku: uniqueSku('soldout'),
    name: soldOutName,
    price: 8000,
    stock: 0,
  })

  await openAs(context, page, 'member', '/catalog')

  const card = page.locator('.catalog-card').filter({ hasText: name })
  const image = card.getByRole('img', { name })
  await expect(image).toBeVisible()
  expect(await image.getAttribute('loading')).toBe('lazy')

  const imageBox = await image.boundingBox()
  expect(imageBox.width).toBeCloseTo(imageBox.height, 0)

  const soldOutCard = page.locator('.catalog-card').filter({ hasText: soldOutName })
  const placeholder = soldOutCard.getByRole('img', { name: 'Gambar barang belum tersedia' })
  await expect(placeholder).toBeVisible()

  const placeholderBox = await placeholder.boundingBox()
  expect(placeholderBox.width).toBeCloseTo(placeholderBox.height, 0)

  await expect(soldOutCard.locator('.stock-badge')).toHaveText('Habis')
  await expect(soldOutCard.getByRole('button', { name: 'Tambah' })).toBeDisabled()

  await page.getByLabel('Cari barang').fill(name)
  await expect(card).toBeVisible()
  await expect(soldOutCard).toBeHidden()
  await page.getByLabel('Cari barang').fill('')

  await card.getByRole('button', { name: 'Tambah' }).click()
  await expect(page.getByLabel(`Jumlah ${name}`)).toHaveValue('1')
  await expect(page.getByText('Total (perkiraan):')).toBeVisible()
  await page.screenshot({ path: '../evidence/screenshots/10-catalog.png', fullPage: true })
})
