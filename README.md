# Screen Time — Chrome Extension

A local-only Chrome extension that tracks how much time you spend on each website, with daily and all-time totals.

## Features

- **Today / History views** — daily breakdown or all-time aggregated stats
- **Bar chart** — top 6 sites for the selected view (Today or History)
- **Site favicons** — each row shows the site's icon, with a coloured-dot fallback
- **One time format everywhere** — `Xmin Ysec` under an hour, `Hhr Mmin S.ssec` when an hour or more (seconds to one decimal place); the minute part is omitted when it is zero, e.g. `2.3sec`, `5min 12.4sec`, `1hr 5min 12.3sec`
- **Badge** — shows whole minutes for the current day
- **CSV export** — every stored `YYYY-MM-DD|domain` row with raw seconds and formatted time
- **Clear data** — wipes all locally stored data
- **Idle-aware tracking** — pauses after 8 minutes idle or when the screen locks

## Tech stack

- **Vite + React + TypeScript** — popup UI
- **Plain JavaScript ES modules** — `public/background.js` service worker and `public/storage.js`
- **Recharts** — bar charts
- **Tailwind CSS v4** — styling

## Structure

```
Screen-Time-Chrome-Extension/
├── index.html
├── package.json
├── vite.config.ts
├── public/
│   ├── manifest.json           # MV3 manifest (no host_permissions)
│   ├── icon.png                # extension/toolbar icon (128x128)
│   ├── background.js           # event-driven service worker
│   └── storage.js              # local storage helpers
├── src/
│   ├── App.tsx                 # popup UI, charts, favicons, CSV
│   ├── main.tsx
│   ├── index.css
│   └── hooks/use-screen-time.ts # storage hooks + shared formatTime()
└── dist/                        # loadable unpacked extension (after build)
```

## Permissions

Only `tabs`, `storage`, `idle`, and `alarms` are requested. There are no `host_permissions`, no blocking, and no cross-device sync.

## Privacy

Only hostnames are stored — no page paths, titles, or content. Usage data is never synced or uploaded, and the manifest requests no `host_permissions`. When the popup is open, it does request favicon images from Google's public favicon service (`google.com/s2/favicons`); that request contains the domain name of each listed site. `referrerPolicy="no-referrer"` is set, and missing icons fall back to a coloured dot.

## Build / load

```bash
npm install
npm run lint
npm run build
```

Then load `dist/` in `chrome://extensions` with **Developer mode** enabled → **Load unpacked**.
