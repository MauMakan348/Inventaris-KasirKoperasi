export function generateIdempotencyKey() {
  const cryptoApi = globalThis.crypto

  if (typeof cryptoApi?.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }

  if (typeof cryptoApi?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    cryptoApi.getRandomValues(bytes)

    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  }

  throw new Error('Browser tidak menyediakan generator kunci aman.')
}

export function payloadSignature(payload) {
  const items = [...payload.items]
    .map((item) => ({
      item_id: Number(item.item_id),
      quantity: Number(item.quantity),
    }))
    .sort((first, second) => first.item_id - second.item_id)

  return JSON.stringify({
    payment_method: payload.payment_method,
    amount_paid: payload.payment_method === 'CASH' ? Number(payload.amount_paid) : null,
    items,
  })
}
