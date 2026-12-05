import client from './client'

export async function listItems() {
  const response = await client.get('/items')
  return response.data.data
}

export async function createItem(payload) {
  const response = await client.post('/items', payload)
  return response.data.data
}

export async function updateItem(id, payload) {
  const response = await client.put(`/items/${id}`, payload)
  return response.data.data
}

export async function deleteItem(id) {
  const response = await client.delete(`/items/${id}`)
  return response.data.data
}

export async function uploadItemImage(id, file) {
  const formData = new FormData()
  formData.append('image', file)
  const response = await client.post(`/items/${id}/image`, formData)
  return response.data.data
}

export async function deleteItemImage(id) {
  const response = await client.delete(`/items/${id}/image`)
  return response.data.data
}
