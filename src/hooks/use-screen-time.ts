import { useEffect, useMemo, useState } from "react"

export interface SiteTime {
  domain: string
  totalSeconds: number
}

export interface AggregateStats {
  siteTotals: SiteTime[]
  mostActiveDay: string
  leastActiveDay: string
  mostVisitedSite: string
  totalAllTime: number
}

/**
 * One format for the whole UI:
 *   < 1 hour  -> "Xmin Ysec"        (minute part omitted when zero)
 *   >= 1 hour -> "Hhr Mmin S.ssec"    (minute part omitted when zero)
 * Seconds are always rounded to one decimal place.
 */
export function formatTime(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? totalSeconds : 0
  // Round to tenths first so a value like 3599.96 carries into 1hr 0.0sec.
  const tenths = Math.round(safe * 10)
  const hours = Math.floor(tenths / 36000)
  const minutes = Math.floor((tenths % 36000) / 600)
  const seconds = (tenths % 600) / 10

  if (hours > 0) {
    const parts = [`${hours}hr`]
    if (minutes > 0) parts.push(`${minutes}min`)
    parts.push(`${seconds.toFixed(1)}sec`)
    return parts.join(" ")
  }

  const secondsPart = `${seconds.toFixed(1)}sec`
  return minutes > 0 ? `${minutes}min ${secondsPart}` : secondsPart
}

type Store = Record<string, number>

function readStore(): Promise<Store> {
  return new Promise((resolve) => {
    chrome.storage.local.get(null, (items) => {
      const result: Store = {}
      for (const [key, value] of Object.entries(items)) {
        const seconds = typeof value === "number" ? value : Number(value)
        if (Number.isFinite(seconds)) result[key] = seconds
      }
      resolve(result)
    })
  })
}

function useStore(): Store {
  const [store, setStore] = useState<Store>({})

  useEffect(() => {
    let alive = true
    const load = () => readStore().then((next) => { if (alive) setStore(next) })
    void load()
    chrome.storage.onChanged.addListener(load)
    return () => {
      alive = false
      chrome.storage.onChanged.removeListener(load)
    }
  }, [])

  return store
}

export function useScreenTime(date: string) {
  const store = useStore()

  const sites = useMemo<SiteTime[]>(() => {
    const prefix = `${date}|`
    return Object.entries(store)
      .filter(([key, seconds]) => key.startsWith(prefix) && seconds > 0)
      .map(([key, seconds]) => ({ domain: key.slice(prefix.length), totalSeconds: seconds }))
      .sort((a, b) => b.totalSeconds - a.totalSeconds)
  }, [store, date])

  const totalTime = sites.reduce((sum, site) => sum + site.totalSeconds, 0)
  return { sites, totalTime }
}

export function useAggregateStats(): AggregateStats {
  const store = useStore()

  return useMemo(() => {
    const byDomain = new Map<string, number>()
    const byDay = new Map<string, number>()
    let totalAllTime = 0

    for (const [key, seconds] of Object.entries(store)) {
      if (seconds <= 0) continue
      const separator = key.indexOf("|")
      if (separator < 0) continue
      const day = key.slice(0, separator)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue
      const domain = key.slice(separator + 1)

      byDomain.set(domain, (byDomain.get(domain) ?? 0) + seconds)
      byDay.set(day, (byDay.get(day) ?? 0) + seconds)
      totalAllTime += seconds
    }

    const siteTotals = Array.from(byDomain, ([domain, totalSeconds]) => ({
      domain,
      totalSeconds,
    })).sort((a, b) => b.totalSeconds - a.totalSeconds)

    const days = Array.from(byDay.entries())
    const mostActiveDay = days.length
      ? days.reduce((best, current) => (current[1] > best[1] ? current : best))[0]
      : "—"
    const leastActiveDay = days.length
      ? days.reduce((best, current) => (current[1] < best[1] ? current : best))[0]
      : "—"
    const mostVisitedSite = siteTotals.length ? siteTotals[0].domain : "—"

    return {
      siteTotals,
      mostActiveDay,
      leastActiveDay,
      mostVisitedSite,
      totalAllTime,
    }
  }, [store])
}
