# JARVIS Desktop — Build State

Working autonomously milestone-by-milestone. Each milestone: implement → typecheck/test/build → runtime verify → docs → commit.

| Milestone | Status | Commit |
| --- | --- | --- |
| M0 Overlay core (transparent HUD, hover click-through, themes, boot, status strip, tray, hotkeys, SQLite settings, logging) | ✅ done + verified on-screen | 1c1bdd2 |
| M1 Command palette (fuzzy+frecency, app index via Get-StartApps, command registry) | ✅ done + verified on-screen | 0d0e0fd |
| M2 Widget engine (drag/resize/persist; clock, weather, system, notes, todo, pomodoro, battery) | ✅ done + verified on-screen | 556bd66 |
| M3 AI (6 providers via AI SDK, DPAPI key vault, streaming chat window, history, clipboard/screen understanding) | ✅ done + UI verified on-screen (live streaming needs Harry's API key — panel ready) | see git log |
| M4 C# JarvisBridge (JSON-RPC stdio: OCR, GSMTC media + Now Playing widget, window enum, SAPI TTS, apps, OCR-screen command) | ✅ done — exe smoke-tested over stdio, 5/5 xunit, spawns with app | see git log |
| M5 Voice (Ctrl+Alt+V, WinRT STT via bridge, Edge-neural→SAPI TTS chain, intent router + AI fallthrough, timers, strip mic indicator) | ✅ done — builds, indicator verified on-screen; full round-trip needs a live mic session (Vosk swapped for WinRT — see ARCHITECTURE decisions; wake word deferred with whisper tier) | see git log |
| M6 Crypto dashboard + news (watchlist+alerts, live candlestick chart, F&G, funding, liquidations, RSS news, AI market summary; Binance→Bybit failover) | ✅ done — all 10 endpoints validated from this network; chart + news verified live on-screen (BTC ~$60.1k) via --test-profile | see git log |
| M7 Notification center | ⬜ | — |
| M8 Workspaces + window manager | ⬜ | — |
| M9 Plugin SDK + gated extras | ⬜ | — |
| M10 Ship (settings UI, a11y, perf, NSIS installer, CI, docs) | ⬜ | — |

## Environment facts
- Repo: `C:\Users\Hp\Documents\New folder (5)\jarvis-desktop` (git, branch main, local only — no remote)
- Electron 43 (Node 24.17 → `node:sqlite` works), Vite 7 + electron-vite 5 + @vitejs/plugin-react 5 (vite 8 / plugin-react 6 are incompatible with electron-vite — do not upgrade), TypeScript 6 (no `baseUrl`; relative `paths`), zod v4 (no `.default({})` chains — defaults via deepMerge in `normalizeSettings`), AI SDK v7.
- Run: `npm run build` then detached `node_modules\.bin\electron.cmd .` (kill running `electron` processes first — single-instance lock).
- Logs: `%APPDATA%\jarvis-desktop\logs\main.log`. DB: `%APPDATA%\jarvis-desktop\jarvis.db`.
- Verify visually by PowerShell `CopyFromScreen` screenshot → Read the PNG. Do NOT use SendKeys (user rejected input injection).
- Plan file: `C:\Users\Hp\.claude\plans\text-you-are-claude-snuggly-marble.md`. Research: task output `w3hwcak86.output` in scratchpad tasks dir.
