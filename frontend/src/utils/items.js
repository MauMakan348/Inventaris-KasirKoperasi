export function filterItemsBySearch(items, search) {
  const term = search.trim().toLowerCase()

  if (term === '') {
    return items
  }

  return items.filter(
    (item) =>
      item.name.toLowerCase().includes(term) || item.sku.toLowerCase().includes(term),
  )
}
