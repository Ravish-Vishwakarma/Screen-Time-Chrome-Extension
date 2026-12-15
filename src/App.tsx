import { useState } from "react"
import { Bar, BarChart, Tooltip, XAxis, YAxis } from "recharts"
import {
  formatTime,
  useAggregateStats,
  useScreenTime,
} from "./hooks/use-screen-time"

const COLORS = [
  "hsl(220, 70%, 50%)",
  "hsl(0, 65%, 50%)",
  "hsl(140, 50%, 45%)",
  "hsl(280, 55%, 55%)",
  "hsl(35, 80%, 50%)",
  "hsl(190, 70%, 45%)",
  "hsl(330, 65%, 50%)",
]

type Tab = "today" | "history"

function Favicon({ domain, color }: { domain: string; color: string }) {
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <span
        className="size-4 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
      />
    )
  }

  return (
    <img
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`}
      width={16}
      height={16}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      className="size-4 shrink-0 rounded-sm"
      onError={() => setFailed(true)}
    />
  )
}

function todayString() {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function shortDate() {
  const d = new Date()
  const months = [
    "jan", "feb", "mar", "apr", "may", "jun",
    "jul", "aug", "sep", "oct", "nov", "dec",
  ]
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`
}

function csvCell(value: string) {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function App() {
  const [tab, setTab] = useState<Tab>("today")
  const { sites: todaySites, totalTime: todayTotal } = useScreenTime(todayString())
  const { siteTotals, mostActiveDay, leastActiveDay, mostVisitedSite, totalAllTime } =
    useAggregateStats()
  const [clearing, setClearing] = useState(false)

  const isHistory = tab === "history"
  const viewSites = isHistory ? siteTotals : todaySites
  const viewTotal = isHistory ? totalAllTime : todayTotal
  const hasData = viewSites.length > 0

  const barData = viewSites.slice(0, 6).map((site) => ({
    name: site.domain.length > 10 ? `${site.domain.slice(0, 8)}…` : site.domain,
    fullName: site.domain,
    value: site.totalSeconds,
  }))

  function exportCsv() {
    chrome.storage.local.get(null, (items) => {
      const rows: string[][] = [["Date", "Domain", "Total Seconds", "Time"]]
      for (const [key, value] of Object.entries(items)) {
        const separator = key.indexOf("|")
        if (separator < 0) continue
        const date = key.slice(0, separator)
        const domain = key.slice(separator + 1)
        const seconds = Number(value)
        if (!Number.isFinite(seconds)) continue
        rows.push([date, domain, String(seconds), formatTime(seconds)])
      }

      const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n")
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
      const link = document.createElement("a")
      link.href = url
      link.download = `screen-time-${todayString()}.csv`
      link.click()
      URL.revokeObjectURL(url)
    })
  }

  function clearAll() {
    if (!window.confirm("Delete all locally stored screen-time data?")) return
    setClearing(true)
    chrome.storage.local.clear(() => window.location.reload())
  }

  return (
    <div className="w-80 bg-white p-4 text-sm text-gray-900">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-base font-semibold">Screen Time</h1>
        <span className="text-xs text-gray-500">{isHistory ? "All time" : shortDate()}</span>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
        <button
          type="button"
          onClick={() => setTab("today")}
          className={`rounded-md py-1 text-xs font-medium ${!isHistory ? "bg-white shadow" : "text-gray-500"}`}
        >
          Today
        </button>
        <button
          type="button"
          onClick={() => setTab("history")}
          className={`rounded-md py-1 text-xs font-medium ${isHistory ? "bg-white shadow" : "text-gray-500"}`}
        >
          History
        </button>
      </div>

      <div className="mb-3 rounded-lg border p-3 text-center">
        <p className="text-xs text-gray-500">
          {isHistory ? "Total all time" : "Total today"}
        </p>
        <span className="text-lg font-semibold">{formatTime(viewTotal)}</span>
      </div>

      {isHistory && hasData && (
        <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-md border px-2 py-1.5">
            <p className="text-gray-500">Top Site</p>
            <p className="truncate font-medium">{mostVisitedSite}</p>
          </div>
          <div className="rounded-md border px-2 py-1.5">
            <p className="text-gray-500">Most Day</p>
            <p className="truncate font-medium">{mostActiveDay}</p>
          </div>
          <div className="rounded-md border px-2 py-1.5">
            <p className="text-gray-500">Least Day</p>
            <p className="truncate font-medium">{leastActiveDay}</p>
          </div>
        </div>
      )}

      {!hasData && (
        <p className="py-4 text-center text-sm text-gray-500">
          {isHistory ? "No history data." : "No data for today."}
        </p>
      )}

      {hasData && (
        <div className="mb-3 flex justify-center">
          <BarChart width={288} height={160} data={barData}>
            <XAxis
              dataKey="name"
              tick={{ fontSize: 10, fill: "currentColor" }}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <YAxis hide />
            <Tooltip
              cursor={{ fill: "rgba(0, 0, 0, 0.04)" }}
              content={({ active, payload }) => {
                const item = payload?.[0]?.payload as
                  | { fullName: string; value: number }
                  | undefined
                if (!active || !item) return null
                return (
                  <div className="rounded-md border bg-white px-2 py-1 text-xs shadow">
                    <p className="font-medium">{item.fullName}</p>
                    <p className="text-gray-500">{formatTime(item.value)}</p>
                  </div>
                )
              }}
            />
            <Bar dataKey="value" radius={[4, 4, 0, 0]} fill="hsl(220, 70%, 50%)" />
          </BarChart>
        </div>
      )}

      {hasData && (
        <ul className="mb-3 space-y-1">
          {viewSites.map((site, index) => (
            <li
              key={site.domain}
              className="flex items-center justify-between gap-2 rounded-md border px-2 py-1.5"
            >
              <span className="flex max-w-[180px] items-center gap-2 truncate">
                <Favicon domain={site.domain} color={COLORS[index % COLORS.length]} />
                {site.domain}
              </span>
              <span className="shrink-0 text-xs text-gray-600">
                {formatTime(site.totalSeconds)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {isHistory && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="flex-1 rounded-md bg-gray-900 px-2 py-1.5 text-xs font-medium text-white"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={clearAll}
            disabled={clearing}
            className="flex-1 rounded-md border px-2 py-1.5 text-xs font-medium text-red-600 disabled:opacity-50"
          >
            Clear data
          </button>
        </div>
      )}
    </div>
  )
}

export default App
