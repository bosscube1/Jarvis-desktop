# JARVIS Desktop — Architecture

## Process model

```
┌─ Electron main (Node 24) ─────────────────────────────────────┐
│ WindowService · HotkeyService · TrayService                   │
│ SettingsStore (node:sqlite kv) · Logger/CrashHandler          │
│ SystemStats sampler                                           │
│ (per milestone: AiService, CryptoService, SearchService,      │
│  VoiceService, PluginHost, NotificationRouter, Workspaces)    │
└──────────────┬───────────────────────────┬────────────────────┘
   typed IPC (contextBridge)        JSON-RPC over stdio (M4+)
┌──────────────┴─────────────┐  ┌──────────┴─────────────────────┐
│ Renderer windows (React 19)│  │ JarvisBridge (C# .NET 8)       │
│ • Overlay (widgets/HUD)    │  │ • OCR (Windows.Media.Ocr)      │
│ • Command palette          │  │ • Media (GSMTC)                │
│ • AI chat panel            │  │ • Win32 window enum/manage     │
│ • Toast layer              │  │ • SAPI TTS fallback            │
│ • Settings                 │  │ • Toast listener (sparse pkg)  │
└────────────────────────────┘  └────────────────────────────────┘
```

## Overlay windowing model

The overlay is a frameless, transparent BrowserWindow covering the work area
of the configured display, at the `screen-saver` z-level.

- **Ambient mode (default):** `setIgnoreMouseEvents(true, { forward: true })` —
  clicks pass through to the desktop, but the DOM still receives mouse-move.
- **Hover interactivity:** the renderer watches mouse-move; entering an element
  marked `data-interactive` requests real mouse input via
  `overlay:setInteractive`, leaving releases it. This is why hovering the
  status strip "just works" while everything else stays click-through.
- **Pinned mode:** `Ctrl+Alt+K` (or tray) pins interactivity for keyboard-heavy
  use; hover-out is ignored until unpinned (`Esc`).
- **Hidden = free:** hiding the overlay hides the window, which removes all
  DWM composition cost (important because a full-screen transparent window
  otherwise forces premultiplied-alpha composition).
- Display hot-plug / EDID swaps (XREAL mode switches) re-dock the window via
  `screen` events.

## Command palette

A second frameless transparent window (pre-created hidden at boot, toggled by
`Ctrl+Space`, hides on blur/Esc), centred on the overlay's display at the
`pop-up-menu` z-level. Ranking runs in the main process:
`fuzzyMatch` (`packages/shared/src/fuzzy.ts`, unit-tested) blended with
frecency (uses × two-week half-life decay, SQLite `frecency` table). Result
providers: the command registry (`commandRegistry.ts` — also the future
surface for voice and plugin commands) and the app index (`appIndex.ts` —
`Get-StartApps` cached in SQLite, refreshed 6-hourly; launch via
`explorer.exe shell:AppsFolder\<AUMID>`).

## Widget engine

Widget *types* live in `@shared/widgets` (metadata) + a renderer component
registry (`widgets/registry.tsx`); widget *instances* (id, type, x/y/w/h,
per-widget `config`) persist as one JSON layout in the SQLite kv store.
Responsibility split: the renderer canvas (`WidgetCanvas.tsx`) owns
interactive edits — drag/resize with pointer capture, config changes — and
saves debounced full layouts (`widgets:save`); the main process owns
add-via-palette (`widgetStore.ts`, broadcasting `widgets:changed`) and seeds
the default layout on first run. Widget chrome (drag header, close, resize
handle) fades in only while the overlay is interactive, which hover already
triggers via `data-interactive` on the frame. Widgets persist their own state
in `config` (notes text, todo items, pomodoro end-timestamp so timers survive
restarts, weather location). Weather data comes from Open-Meteo through the
main process (`weatherService.ts`, 10-min cache) because the renderer CSP
allows no remote connections; GPU stats come from `nvidia-smi` when present
(auto-disabled otherwise).

## AI layer

`aiService.ts` wraps the Vercel AI SDK: one `streamText` path for all six
providers (Anthropic / OpenAI / Google / OpenRouter natively; Ollama and
LM Studio through `@ai-sdk/openai-compatible` against their local `/v1`
endpoints). Streams broadcast `ai:delta` / `ai:done` events keyed by
requestId with per-request AbortControllers for cancellation. Conversations
persist in SQLite (`chatStore.ts`); attachments resolve in the main process
(clipboard text/image via `clipboard`, screen via `desktopCapturer` capped at
~1568 px for vision payloads). API keys live in the DPAPI vault
(`core/keyVault.ts`) — renderers only ever see `hasKey` booleans. The chat
panel is a right-anchored window (`chatWindowService.ts`) that hides on Esc
but not on blur.

## JarvisBridge (C# sidecar)

`bridge/JarvisBridge` is a .NET 8 (`net8.0-windows10.0.19041.0`) console app
speaking line-delimited JSON-RPC on stdio: requests `{id, method, params}` →
`{id, result|error}`, plus pushed events `{event, payload}` (e.g.
`media:changed` from GSMTC subscriptions, `bridge:ready`). The router is
pure and unit-tested (xunit, `bridge/JarvisBridge.Tests`). Services: OCR
(`Windows.Media.Ocr`, works unpackaged), media (GSMTC snapshot + transport
control + artwork), windows (EnumWindows/SetForegroundWindow/SetWindowPos
with cloaked/toolwindow filtering), TTS (SAPI fallback tier), apps
(shell:AppsFolder COM). The Node client (`src/main/services/bridge.ts`)
spawns the exe (dev: bin/Release; packaged: resources/bridge), id-matches
responses with timeouts, dispatches events, and restarts with exponential
backoff (5 max, counter resets after 60 s uptime). Missing exe = graceful
degradation (media widget shows BRIDGE OFFLINE).

## Voice pipeline

`voiceService.ts` runs the state machine (idle → listening → processing →
speaking → idle, broadcast as `voice:state` for the status-strip indicator).
Listening = bridge `stt.recognizeOnce` (WinRT dictation, endpoints ~0.8 s of
silence). `voiceRouter.ts` matches deterministic intents (apps via the fuzzy
matcher against the app index, timers via `timerService.ts`, screenshots,
overlay/theme control, screen/clipboard AI shortcuts) and falls through to a
rolling AI voice conversation; replies are stripped of markdown
(`speechify`) and spoken. TTS chain in `ttsService.ts`: Edge neural mp3
synthesized in main → played by the overlay renderer (`VoicePlayer`,
completion reported via `voice:playbackDone`) → SAPI via bridge on failure,
with a 10-minute re-probe of the Edge tier.

## Crypto engine

`cryptoService.ts` — keyless public market data with failover. Spot tickers
and klines ride a Binance market-data WS (`data-stream.binance.vision`
combined streams); if the socket never opens (451 geo-block), the engine
permanently fails over to Bybit v5 public WS for the session. Klines REST
seeds come from `data-api.binance.vision` → Bybit fallback. Liquidations are
self-aggregated from Bybit's `allLiquidation` stream into a rolling 1-hour
window (Coinglass has no free tier); funding is polled from Bybit linear
tickers every 5 min; Fear & Greed from alternative.me with a 1 h cache.
Ticker broadcasts are throttled to 1 Hz; price alerts (kv-persisted) are
checked on each broadcast and fire TTS + `crypto:alert`. The engine is
refcounted (`crypto:subscribe` per widget) AND gated on overlay visibility —
zero sockets, zero timers when nothing shows. `scripts/check-data-sources.mjs`
validates every endpoint including WS handshakes.

## IPC contract

`packages/shared/src/ipc.ts` defines `RpcContracts` (invoke/handle) and
`EventContracts` (main → renderer broadcast). The preload script bridges only
channels present in those contracts (runtime allowlist), and both sides are
compile-time checked against the same types. Renderers have
`sandbox: true, contextIsolation: true, nodeIntegration: false`.

## Settings

Single source of truth in main (`settingsStore`), persisted as JSON in a
SQLite kv table (`node:sqlite`, WAL). All values validated by the shared zod
schema; partial/corrupt data deep-merges over `DEFAULT_SETTINGS`. Changes
broadcast to every window and re-register hotkeys.

## Theming

A theme is a flat token set (`packages/shared/src/themes.ts`). The renderer
maps tokens + appearance settings to `--j-*` CSS variables on `:root`;
components style themselves exclusively through those variables. Glass is
done in CSS (translucent fill + gradient + border + backdrop blur between HUD
layers) — never via undocumented DWM composition APIs.

## Logging & crash handling

`electron-log` with 5 MB rotation into `%APPDATA%/jarvis-desktop/logs`,
scoped loggers per subsystem, renderer logs routed over IPC
(`log:write`), unhandled errors captured, local-only minidumps via
`crashReporter` (`uploadToServer: false`).

## Design language

Deep navy glass, cyan primary; green = good, amber = warn, red = danger.
Monospace (`Cascadia Mono`) for data readouts, Segoe UI Variable for chrome.
Signature motifs: corner brackets, boot sequence, subtle scan-lines, status
strip. Restraint over spectacle — Vision Pro, not hacker-green.

## Decisions log

- **Electron over Qt6/C++** (2026-07-01, approved): machine has no C++
  toolchain (~12–15 GB install); Electron builds today, has the best Windows
  click-through API (`forward: true`), and `desktopCapturer` for OCR/screen AI.
- **`node:sqlite` over better-sqlite3**: zero native-module ABI risk;
  verified working in Electron 43 (Node 24.17).
- **CSS glass over DWM acrylic**: `SetWindowCompositionAttribute` is
  undocumented and breaks across Win11 builds; system backdrops fight
  per-pixel-alpha transparency.
- **`CalculateNativeWinOcclusion` disabled** so Windows never throttles the
  overlay as "occluded".
- **WinRT SpeechRecognizer over the `vosk` npm binding** (2026-07-02): the
  vosk Node binding rides unmaintained ffi-napi, which breaks on modern
  Electron/Node; WinRT dictation needs no model downloads and rides the
  bridge we already ship. whisper.cpp (CUDA) remains the documented
  high-accuracy upgrade path. Wake-word support is deferred with it (needs a
  local hotword model).
- **OpenRouter via `@ai-sdk/openai-compatible`** (2026-07-02): the dedicated
  provider package peer-locks `ai@^6`; OpenRouter speaks the OpenAI dialect
  natively, so the compatible adapter serves it with one less dependency.
