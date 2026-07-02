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
| M7 Notification center (toast window, center panel + bell, crypto/timer/downloads routing, DND) | ✅ done — toast verified on-screen via --test-notification | c22be80 |
| M8 Workspaces (capture/apply theme+widgets+windows via palette; bridge window re-placement) | ✅ done — typechecked, palette commands registered (built by subagent, integrated) | 941d2a9 |
| M9 Plugin system (trusted in-process host, typed SDK, PLUGINS.md, 2 examples) | ✅ done — hello-jarvis verified activating in test profile | 0bdb604 |
| M10 Settings window + docs + CI + packaging | ✅ done — NSIS installer built (release/JARVIS-Desktop-Setup-0.1.0.exe, 108.7 MB) and the packaged build smoke-tested: boots with bridge from resourcesPath, live crypto/news; launchAtLogin wired (packaged builds) | 26c4fb4+ |

## Post-v1 backlog (deliberately deferred, documented)
- System toast interception (UserNotificationListener) — requires signed sparse MSIX package identity; polling design researched, see plan file.
- Everything search integration + browser history/bookmarks palette providers; clipboard history.
- whisper.cpp CUDA STT tier + wake word (WinRT tier shipped; vosk npm rejected — unmaintained ffi-napi).
- AirHidProvider head tracking for Air 1/2 (Harry's XREAL 1S anchors natively — NullProvider is correct for his hardware).
- Exchange-authenticated portfolio balances (read-only keys).
- launchAtLogin actual wiring (app.setLoginItemSettings), accessibility + idle-CPU measurement pass, installer install/uninstall smoke test.

## Environment facts
- Repo: `C:\Users\Hp\Documents\New folder (5)\jarvis-desktop` (git, branch main, local only — no remote)
- Electron 43 (Node 24.17 → `node:sqlite` works), Vite 7 + electron-vite 5 + @vitejs/plugin-react 5 (vite 8 / plugin-react 6 are incompatible with electron-vite — do not upgrade), TypeScript 6 (no `baseUrl`; relative `paths`), zod v4 (no `.default({})` chains — defaults via deepMerge in `normalizeSettings`), AI SDK v7.
- Run: `npm run build` then detached `node_modules\.bin\electron.cmd .` (kill running `electron` processes first — single-instance lock).
- Logs: `%APPDATA%\jarvis-desktop\logs\main.log`. DB: `%APPDATA%\jarvis-desktop\jarvis.db`.
- Verify visually by PowerShell `CopyFromScreen` screenshot → Read the PNG. Do NOT use SendKeys (user rejected input injection).
- Plan file: `C:\Users\Hp\.claude\plans\text-you-are-claude-snuggly-marble.md`. Research: task output `w3hwcak86.output` in scratchpad tasks dir.
