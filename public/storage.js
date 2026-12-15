/** Shared plain-JS storage helpers for the service worker. */

export function getDomain(url) {
  try {
    const hostname = new URL(url).hostname.toLowerCase()
    return hostname.startsWith("www.") ? hostname.slice(4) : hostname
  } catch {
    return ""
  }
}

export function keyFor(day, domain) {
  return `${day}|${domain}`
}

export function localDay(timestamp) {
  const date = new Date(timestamp)
  const pad = (value) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export async function addSeconds(key, seconds) {
  if (!key || !Number.isFinite(seconds) || seconds <= 0) return
  const items = await chrome.storage.local.get(key)
  const total = (Number(items[key]) || 0) + seconds
  await chrome.storage.local.set({ [key]: total })
}
