import client from './client'

export async function checkout(payload, idempotencyKey) {
  const response = await client.post('/orders', payload, {
    headers: { 'Idempotency-Key': idempotencyKey },
  })

  const replayed =
    response.headers['idempotent-replayed'] === 'true' ||
    response.headers['Idempotent-Replayed'] === 'true'

  return { order: response.data.data, replayed }
}

export async function listOrders() {
  const response = await client.get('/orders')
  return response.data.data
}

export async function getOrder(id) {
  const response = await client.get(`/orders/${id}`)
  return response.data.data
}
