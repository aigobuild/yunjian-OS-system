# Yunjian OS System

> ⭐ **Like this project? [Star the repo](https://github.com/aigobuild/yunjian-OS-system) to show your support!** ⭐

[![GitHub stars](https://img.shields.io/github/stars/aigobuild/yunjian-OS-system?style=social)](https://github.com/aigobuild/yunjian-OS-system/stargazers)

A browser-based desktop environment — wallpaper, menubar, dock, and a physics playground — plus a local Node server that renders AI-designed pages with headless Chrome.

### 🔗 Live Demo

Try the desktop shell right away: **https://aigobuild.github.io/yunjian-OS-system/**

> The live site is the static desktop shell (menubar, dock, physics playground). The Bot Builder / render features need the local Node server below.

![Yunjian OS desktop screenshot](./screenshot.png)

Built as a static front end (`index.html` + `os-ui.js`) with a small HTTP server (`os-server/server.js`) providing the bot registry, flow persistence, and the Playwright render pipeline.

---

## What's inside

```
Yunjian OS System/
├── index.html              Desktop shell, dock, menubar, physics engine
├── os-ui.js                Designer canvas, build preview, Bot Builder wiring
├── assets/
│   ├── arthur-brand.css    Brand tokens and shared styles
│   ├── arthur-brand.js     Brand behaviour
│   ├── yunjian-wallpaper.jpg
│   └── *.svg               Dock icons (WorkBuddy, Claude, OpenCode)
└── os-server/
    ├── server.js           HTTP server + render API
    ├── bots.json           Bot registry (local state, gitignored)
    ├── flow.json           Bot flow steps (local state, gitignored)
    ├── builds/             Rendered HTML output
    └── screenshots/        Playwright screenshots of builds
```

## Features

**Desktop shell** — macOS-style menubar and glass dock over a wallpaper background. The dock holds Finder, Mail, Calendar, Bot Builder, Settings, and Trash, plus three buttons that spawn physics bodies onto the desktop.

**Physics playground** — a small custom rigid-body simulation. Drop files, bombs, or a 40-drop water burst and watch them bounce off the floor and each other. Files occasionally spawn as `VIRUS.exe` and trigger a warning toast; Trash clears everything.

**Bot Builder** — create bots with a name, role, internal prompt, and colour. Chain them into an ordered flow. Both persist to JSON on the server, so they survive a reload.

**Designer** — a block canvas where you compose a page from Hero / Card / Pill blocks. **Render → browser** sends the markup to the server, which sanitises it, writes an HTML file, and screenshots it with headless Chrome. The resulting build opens in an editable iframe: click any element, change its text or CSS classes, then save the build.

## Requirements

- **Node.js** 18 or newer
- **Google Chrome** installed at the default macOS path:
  `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`

Chrome is required only by the render pipeline. The desktop shell works without it.

## Getting started

```bash
cd "os-server"
npm install
npm start
```

Then open **http://127.0.0.1:8126**.

The server binds to `127.0.0.1` on port `8126`. It serves the whole project directory statically plus the API below, so you don't need a separate static server for `index.html`.

To confirm it's healthy:

```bash
curl http://127.0.0.1:8126/api/status
# {"ok":true,"chrome":true,"bots":0}
```

`chrome: false` means Chrome wasn't found at the hardcoded path — renders will fail but everything else still works.

## API

All routes are JSON. Mutating routes are `POST` / `DELETE`.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/status` | Health check — Chrome availability and bot count |
| `GET` | `/api/bots` | List all bots |
| `POST` | `/api/bots` | Create a bot (`name` required; `role`, `prompt`, `color` optional) |
| `DELETE` | `/api/bots?id=` | Delete a bot by id |
| `GET` | `/api/flow` | Read the saved flow steps |
| `POST` | `/api/flow` | Replace flow steps (`steps` array, capped at 20) |
| `POST` | `/api/render` | Render markup to HTML + screenshot; returns `{id, url, screenshot}` |
| `POST` | `/api/save-build` | Overwrite an existing build (`id`, `html`) |

## Notes and limitations

**Local state is per-machine.** `bots.json` and `flow.json` are gitignored because they hold whatever you've saved locally. Nothing is synced between machines.

**Rendering is sandboxed but not hardened.** `/api/render` strips `<script>` tags, inline `on*` handlers, and `javascript:` URLs before writing anything to disk, then loads the result from a `file://` path. That's enough for a local dev tool; it is not a security boundary. Don't expose this server to an untrusted network as-is.

**Several dock icons are placeholders.** WorkBuddy, Claude Code, and OpenCode are marked `aria-disabled` with an "agent bridge not connected" tooltip — they render but do nothing. The Computer / Bot 01 panel is likewise a visual preview with no E2B connection behind it.

**No test suite.** Verification so far is manual, through the browser and the `/api/status` endpoint.

## Support the Project

If Yunjian OS is useful or you like what you see, give the repo a ⭐ — it helps others find the project.

[![GitHub stars](https://img.shields.io/github/stars/aigobuild/yunjian-OS-system?style=for-the-badge)](https://github.com/aigobuild/yunjian-OS-system/stargazers)

## License

No license has been chosen yet. Until one is added, the default is all rights reserved.
