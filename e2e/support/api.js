const apiBaseURL = process.env.E2E_API_URL || `http://127.0.0.1:${process.env.E2E_BACKEND_PORT || 8100}/api`

async function request(path, { token, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${apiBaseURL}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(json.message || `HTTP ${response.status}`)
    error.status = response.status
    error.body = json
    throw error
  }
  return json.data
}

export async function login(email, password) {
  return request('/auth/login', { method: 'POST', body: { email, password } })
}

export async function register(name, email, password) {
  return request('/auth/register', { method: 'POST', body: { name, email, password } })
}

export async function createItem(token, item) {
  return request('/items', { token, method: 'POST', body: item })
}

export async function updateItem(token, id, item) {
  return request(`/items/${id}`, { token, method: 'PUT', body: item })
}

export async function restock(token, id, quantity, note = 'E2E restock') {
  return request(`/items/${id}/restock`, { token, method: 'POST', body: { quantity, note } })
}

export async function opname(token, id, actual_stock, note = 'E2E opname') {
  return request(`/items/${id}/stock-opname`, { token, method: 'POST', body: { actual_stock, note } })
}

export async function listItems(token) {
  return request('/items', { token })
}

export async function uploadItemImage(token, id, buffer, filename = 'e2e.png', contentType = 'image/png') {
  const form = new FormData()
  form.append('image', new Blob([buffer], { type: contentType }), filename)
  const response = await fetch(`${apiBaseURL}/items/${id}/image`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: form,
  })
  const json = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(json.message || `HTTP ${response.status}`)
    error.status = response.status
    error.body = json
    throw error
  }
  return json.data
}

export async function deleteItemImage(token, id) {
  return request(`/items/${id}/image`, { token, method: 'DELETE' })
}

export async function deleteItem(token, id) {
  return request(`/items/${id}`, { token, method: 'DELETE' })
}

export async function getItem(token, id) {
  return request(`/items/${id}`, { token })
}

export async function listMovements(token, id) {
  return request(`/items/${id}/movements`, { token })
}

export async function checkout(token, items, payment_method = 'TRANSFER', amount_paid, key) {
  const headers = key ? { 'Idempotency-Key': key } : undefined
  return request('/orders', {
    token,
    method: 'POST',
    body: { items, payment_method, ...(amount_paid === undefined ? {} : { amount_paid }) },
    headers,
  })
}

export async function listOrders(token) {
  return request('/orders', { token })
}

export async function getOrder(token, id) {
  return request(`/orders/${id}`, { token })
}

export async function report(token, from, to) {
  return request(`/reports/sales?from=${from}&to=${to}`, { token })
}

export function uniqueSku(label) {
  return `E2E-${process.env.E2E_RUN_ID || Date.now()}-${label}`.slice(0, 80)
}
