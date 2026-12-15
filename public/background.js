import { addSeconds, getDomain, keyFor, localDay } from "./storage.js"

const IDLE_SECONDS = 8 * 60
const MAX_SESSION_MS = IDLE_SECONDS * 1000
const ACTIVE_KEY = "screenTime:active"
const PENDING_KEY = "screenTime:pending"
const ALARM_NAME = "screen-time-refresh"

// All state changes go through one queue so overlapping Chrome events cannot race.
let queue = Promise.resolve()
function enqueue(work) {
  queue = queue.then(work, work)
  return queue.catch((error) => console.error("[screen-time]", error))
}

async function activeTabDomain() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  return tab && tab.url ? getDomain(tab.url) : ""
}

async function readState() {
  const items = await chrome.storage.local.get([ACTIVE_KEY, PENDING_KEY])
  return {
    active: items[ACTIVE_KEY] || null,
    pending: Array.isArray(items[PENDING_KEY]) ? items[PENDING_KEY] : [],
  }
}

async function closeSession(now) {
  const { active, pending } = await readState()
  if (!active) return

  const elapsed = Math.max(0, Math.min(now - active.startedAt, MAX_SESSION_MS))
  if (elapsed > 0) {
    pending.push({
      key: keyFor(active.day, active.domain),
      seconds: elapsed / 1000,
    })
  }
  await chrome.storage.local.set({
    [ACTIVE_KEY]: null,
    [PENDING_KEY]: pending,
  })
}

async function flushPending() {
  const { pending } = await readState()
  if (pending.length === 0) return

  const totals = new Map()
  for (const entry of pending) {
    totals.set(entry.key, (totals.get(entry.key) || 0) + entry.seconds)
  }
  for (const [key, seconds] of totals) await addSeconds(key, seconds)
  await chrome.storage.local.set({ [PENDING_KEY]: [] })
}

async function updateBadge() {
  const prefix = `${localDay(Date.now())}|`
  const items = await chrome.storage.local.get(null)
  const total = Object.entries(items).reduce((sum, [key, value]) => {
    return key.startsWith(prefix) ? sum + (Number(value) || 0) : sum
  }, 0)
  const minutes = Math.floor(total / 60)
  await chrome.action.setBadgeText({ text: minutes > 0 ? String(minutes) : "" })
  await chrome.action.setBadgeBackgroundColor({ color: "#2563eb" })
}

async function reconcile() {
  const now = Date.now()
  const state = await chrome.idle.queryState(IDLE_SECONDS)
  const domain = state === "active" ? await activeTabDomain() : ""

  await closeSession(now)
  await flushPending()

  if (domain) {
    await chrome.storage.local.set({
      [ACTIVE_KEY]: { domain, day: localDay(now), startedAt: now },
    })
  }
  await updateBadge()
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.idle.setDetectionInterval(IDLE_SECONDS)
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 })
})

chrome.runtime.onStartup.addListener(() => enqueue(reconcile))

chrome.idle.setDetectionInterval(IDLE_SECONDS)
chrome.idle.onStateChanged.addListener(() => enqueue(reconcile))

chrome.tabs.onActivated.addListener(() => enqueue(reconcile))
chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.status === "complete" || changeInfo.url) enqueue(reconcile)
})
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) enqueue(reconcile)
})
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) enqueue(reconcile)
})
