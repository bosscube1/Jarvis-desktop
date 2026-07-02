# JARVIS Desktop

A premium AI-powered overlay assistant for Windows 11, designed for XREAL AR glasses and fully usable on any monitor. A transparent, always-on-top HUD that feels like an operating system layer: command palette, widgets, streaming AI chat, voice, crypto dashboard, notifications, workspaces, and a plugin system — elegant glass, never a cheesy hacker interface.

## Status

All core milestones implemented (M0–M10). See [STATE.md](STATE.md) for the verified status of each and the post-v1 backlog. Implemented:

- **M10 — Ship**: Settings window (*Open Settings* in the palette — appearance/overlay/hotkeys/voice/notifications/general), full docs ([USER-GUIDE](docs/USER-GUIDE.md), [DEVELOPMENT](docs/DEVELOPMENT.md), [PLUGINS](docs/PLUGINS.md)), GitHub Actions CI, NSIS installer (`npm run package` → `release/JARVIS-Desktop-Setup-*.exe`).
- **M9 — Plugins**: trusted in-process plugin host with a typed SDK (`@jarvis/plugin-sdk`) — commands, notifications, storage, fetch, TTS; examples in [plugins/examples](plugins/examples); guide in [docs/PLUGINS.md](docs/PLUGINS.md).
- **M8 — Workspaces**: *Save Workspace: Coding/Trading/Gaming/Writing/Meeting* snapshots theme + widget layout + window positions; *Workspace: <name>* restores it all, re-placing app windows via the bridge.
- **M7 — Notifications**: elegant glass toasts (hover-pause, click-to-open), notification center behind the ◔ bell, Do Not Disturb, downloads watcher, crypto-alert + timer routing.

- **M0 — Overlay core**: transparent click-through overlay (hover-aware via forwarded mouse events), boot sequence, status strip (clock / CPU / RAM / battery / mode), system tray, global hotkeys, theme engine with 6 built-in themes, SQLite settings store, structured logging + crash dumps.
- **M1 — Command palette** (`Ctrl+Space`): fuzzy search with match highlighting across every installed application (Win32 + Store, via the shell apps folder) and built-in commands (overlay controls, theme switching, restart/quit), frecency-based ranking, full keyboard navigation.
- **M2 — Widget engine**: draggable/resizable glass widgets with persistent layout (chrome appears on hover/interactive mode; add via palette "Add Widget: …", remove via ✕). Built-ins: Clock, Weather (Open-Meteo with city search), System monitor (CPU/RAM/GPU meters + CPU sparkline), Notes, To-Do, Pomodoro (survives restarts), Battery.
- **M6 — Crypto dashboard + news**: six widgets — *Watchlist* (live prices/24h via Binance WS with automatic Bybit failover; add symbols and set ⚑ price alerts inline — alerts fire as spoken announcements), *Chart* (live candlesticks, symbol + 1m–1d interval switching), *Fear & Greed* gauge (alternative.me), *Funding* (perp rates + countdown, Bybit), *Liquidations* (rolling 1h long/short totals self-aggregated from the exchange stream), *News* (RSS: CoinDesk/Cointelegraph/Decrypt by default, click to open). Palette: *AI Market Summary* feeds the live tape to the AI. The whole engine only runs while crypto widgets exist and the overlay is visible. `node scripts/check-data-sources.mjs` health-checks every endpoint.
- **M5 — Voice** (`Ctrl+Alt+V` or the MIC segment in the status strip): speak a command, JARVIS listens (WinRT speech recognition via the bridge, auto-endpoints on silence), routes deterministic intents — *open/launch apps, set/cancel timers, take a screenshot, hide/show overlay, switch theme, summarize screen, explain clipboard* — and hands anything else to the AI, speaking the reply with Edge neural TTS (`en-GB-RyanNeural` by default) falling back to offline SAPI. Timers announce out loud when done.
- **M4 — JarvisBridge (C#/.NET 8 sidecar)**: JSON-RPC over stdio for the Windows-native layer — OCR (`Windows.Media.Ocr`), now-playing + transport controls (GSMTC, powering the *Now Playing* widget with artwork and live progress), window enumeration/manipulation, SAPI TTS fallback, app enumeration. Auto-restarts on crash; everything degrades gracefully when it's absent. New palette command: *OCR Screen to Clipboard*. Build with `npm run bridge:build`.
- **M3 — AI** (`Ctrl+Alt+C`): streaming chat panel with markdown + syntax highlighting, conversation history, and six providers — Anthropic, OpenAI, Google, OpenRouter, plus local Ollama and LM Studio (OpenAI-compatible endpoints, configurable base URLs). API keys are DPAPI-encrypted via `safeStorage` and never leave the main process. Palette commands: *Open AI Chat*, *Summarize My Screen* (screen capture → vision model), *Explain Clipboard* (text or image).

## Default hotkeys

| Hotkey | Action |
| --- | --- |
| `Ctrl+Alt+J` | Show / hide the overlay |
| `Ctrl+Alt+K` | Pin / unpin interactive mode (`Esc` releases) |
| `Ctrl+Space` | Command palette (M1) |

The overlay is **click-through by default**; hovering anything interactive (e.g. the status strip) makes it clickable automatically.

## Development

Requirements: Node ≥ 22 (repo developed on Node 24), Windows 11. No C++ toolchain needed.

```powershell
npm install
npm run dev        # dev with HMR
npm run typecheck
npm run build      # production build into out/
npm start          # run the production build
npm test
```

## Architecture (short version)

- **Electron main process** — window management, hotkeys, tray, settings (SQLite via `node:sqlite`), and every service (AI, crypto, search, voice…). Renderers never touch Node or Win32 directly.
- **Renderer (React 19 + Tailwind v4 + motion)** — one bundle, multiple surfaces selected by `?surface=` (overlay, palette, chat, settings, toasts). All theming flows through `--j-*` CSS variables.
- **JarvisBridge (C#/.NET 8, from M4)** — JSON-RPC sidecar for WinRT/Win32: OCR, media sessions, window enumeration, TTS fallback, notification listener.
- **packages/shared** — the typed IPC contract; the preload bridge only allows channels declared there.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full picture.

## XREAL glasses

The glasses present as a normal external display — the overlay simply targets that display (`overlay.display` setting). XREAL One-series (incl. 1S) anchor the screen natively on-glasses via the X1 chip; no host tracking is required. Optional host-side head tracking for Air 1/2 arrives as a plugin (M9) behind a modular `ITrackingProvider` interface.
