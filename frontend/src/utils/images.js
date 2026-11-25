const FALLBACK_API_BASE = 'http://localhost:8000/api'

/**
 * Build an absolute image URL from the API origin.
 *
 * The API returns a relative path such as `/storage/items/abc.png`. The
 * frontend may run on a different port, so the path must be prefixed with the
 * origin of `VITE_API_BASE_URL`, not the frontend origin.
 */
export function buildImageUrl(imagePath) {
  if (!imagePath) {
    return null
  }

  const base = import.meta.env.VITE_API_BASE_URL || FALLBACK_API_BASE
  let origin = ''

  try {
    origin = new URL(base, window.location.origin).origin
  } catch {
    origin = window.location.origin
  }

  return `${origin}${imagePath.startsWith('/') ? imagePath : `/${imagePath}`}`
}
