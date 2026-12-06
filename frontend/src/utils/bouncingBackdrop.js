const STORAGE_KEY = 'kudakan_bouncing_backdrop'

export function readBouncingBackdropPreference() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

export function writeBouncingBackdropPreference(enabled) {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(enabled))
  } catch {
    // Appearance preference remains session-local when storage is unavailable.
  }
}
