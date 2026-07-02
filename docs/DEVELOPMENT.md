# JARVIS Desktop Development Guide

## Prerequisites

- **Node.js** ≥ 22 (developed and tested on Node 24)
- **.NET 8 SDK** (for the JarvisBridge sidecar)
- **Windows 11** (for XREAL integration and Windows-native APIs)
- **No C++ toolchain needed** — the repo uses pure JavaScript/TypeScript and managed .NET

Verify your setup:
```powershell
node --version    # Should be 24.x or later
npm --version     # Should be 10.x or later
dotnet --version  # Should be 8.0.x
```

## Setup

Clone the repository and install dependencies:

```powershell
git clone <repo-url>
cd jarvis-desktop
npm install
npm run bridge:build
npm run dev
```

## Scripts Reference

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start dev server with hot module reload (HMR). Rebuilds Electron app on file changes; connect DevTools via http://localhost:5173. |
| `npm run build` | Production build into `out/`. Minified, optimized for ship. |
| `npm start` | Run the production build from `out/`. Requires `npm run build` first. |
| `npm run typecheck` | Type-check via TypeScript without emitting. Catches type errors early. |
| `npm run test` | Run vitest (unit tests across the codebase). |
| `npm run bridge:build` | Build the C# JarvisBridge sidecar (`bridge/JarvisBridge`). Output: `resources/bridge/JarvisBridge.exe`. |
| `npm run bridge:test` | Run xunit tests for the bridge (5 test suites, covers JSON-RPC router, OCR, media, windows, TTS). |
| `npm run package` | Create an NSIS installer (requires InnoSetup; outputs to `dist/`). |

## Repository Layout

```
jarvis-desktop/
├── src/
│   ├── main/
│   │   ├── services/          # Electron main process services
│   │   │   ├── aiService.ts   # Vercel AI SDK wrapper (6 providers)
│   │   │   ├── cryptoService.ts # Binance WS + Bybit failover
│   │   │   ├── voiceService.ts  # WinRT STT state machine
│   │   │   ├── windowService.ts # Overlay + palette window management
│   │   │   ├── trayService.ts   # System tray
│   │   │   ├── hotkeyService.ts # Global hotkey registration
│   │   │   ├── widgetStore.ts   # Widget persistence & add-via-palette
│   │   │   ├── settingsStore.ts # SQLite kv store
│   │   │   ├── weatherService.ts # Open-Meteo 10-min cache
│   │   │   ├── logger.ts        # Structured logging (electron-log)
│   │   │   ├── crashHandler.ts  # Minidumps & error capture
│   │   │   └── bridge.ts        # C# sidecar JSON-RPC stdio client
│   │   └── index.ts            # Main Electron entry point
│   ├── preload/
│   │   └── index.ts            # contextBridge (typed IPC only)
│   └── renderer/
│       ├── surfaces/           # React apps for each window
│       │   ├── overlay.tsx     # Main HUD (widgets + status strip)
│       │   ├── palette.tsx     # Command palette
│       │   ├── chat.tsx        # AI chat panel
│       │   └── toasts.tsx      # Notification layer
│       ├── widgets/
│       │   ├── registry.tsx    # Widget component registry
│       │   ├── Clock.tsx
│       │   ├── Weather.tsx
│       │   ├── System.tsx
│       │   ├── Notes.tsx
│       │   ├── ToDo.tsx
│       │   ├── Pomodoro.tsx
│       │   ├── Battery.tsx
│       │   ├── NowPlaying.tsx
│       │   ├── Watchlist.tsx
│       │   ├── Chart.tsx
│       │   ├── FearGreed.tsx
│       │   ├── Funding.tsx
│       │   ├── Liquidations.tsx
│       │   └── News.tsx
│       ├── components/         # Shared UI components (glass, buttons, etc.)
│       └── app.tsx            # Root app dispatcher
├── packages/
│   └── shared/
│       └── src/
│           ├── ipc.ts          # ⚠️ Typed RPC contract (security allowlist)
│           ├── settings.ts     # Zod schema + DEFAULT_SETTINGS
│           ├── widgets.ts      # Widget metadata & interfaces
│           ├── ai.ts           # AI provider enum & metadata
│           ├── fuzzy.ts        # Fuzzy match algorithm (unit-tested)
│           ├── themes.ts       # Token sets for 6 themes
│           └── merge.ts        # Deep merge utility for settings
├── bridge/
│   ├── JarvisBridge/
│   │   ├── Program.cs          # JSON-RPC stdio server entry
│   │   ├── RpcRouter.cs        # Method dispatcher (pure, testable)
│   │   ├── Services/           # OCR, Media, Windows, TTS, Apps
│   │   └── Models/             # JSON contracts
│   └── JarvisBridge.Tests/    # xunit (5 suites, 100% of router)
├── plugins/                    # Plugin SDK (M9)
├── scripts/
│   ├── check-data-sources.mjs  # Health-check crypto & news endpoints
│   └── ...
├── docs/
│   ├── ARCHITECTURE.md         # Deep dive into design
│   ├── USER-GUIDE.md           # End-user manual
│   └── DEVELOPMENT.md          # This file
├── vite.config.ts
├── electron.vite.config.ts
├── tsconfig.json
└── package.json
```

## Key Development Concepts

### IPC Contract (Security Allowlist)

The file `packages/shared/src/ipc.ts` defines a single source of truth: every channel a renderer can invoke is explicitly declared here.

```typescript
export interface RpcContracts {
  'overlay:setInteractive': { params: boolean; result: void }
  'overlay:screenshot': { params: void; result: Uint8Array }
  // ...
}

export interface EventContracts {
  'widgets:changed': WidgetInstance[]
  'theme:changed': ThemeId
  // ...
}
```

**Why:** The preload script uses this type to create a `contextBridge` that only exposes these channels. Renderers cannot invoke arbitrary IPC calls—this is your first line of defense against renderer compromise.

**Before adding a new IPC channel:**
1. Add it to `RpcContracts` or `EventContracts`.
2. Update both main (`ipcMain.handle(...)`) and preload (`contextBridge.exposeInMainWorld(...)`) to match.
3. TypeScript will catch mismatches at compile time.

### Settings & Configuration

Settings are stored in SQLite (key-value, WAL mode) at `%APPDATA%/jarvis-desktop/jarvis.db`.

**Schema:**
```typescript
// packages/shared/src/settings.ts
export const SettingsSchema = z.object({
  general: z.object({ launchAtLogin: z.boolean(), ... }),
  appearance: z.object({ themeId: z.string(), glassOpacity: z.number(), ... }),
  hotkeys: z.object({ togglePalette: z.string(), ... }),
  // ... (notifications, voice, ai, overlay)
})

export const DEFAULT_SETTINGS: Settings = { /* defaults */ }
export function normalizeSettings(input: unknown): Settings { /* deep merge + validate */ }
```

**Reading/writing:**
- Main process owns the `settingsStore` singleton.
- Renderers read settings via `ipc:getSettings()` and listen to `settings:changed` events.
- Partial updates (`settingsStore.set('hotkeys.togglePalette', 'Control+Shift+Space')`) are merged over defaults before validation, so corrupt data degrades gracefully.

**Zod quirks (v4):**
- No `.default({})` chains—use `deepMerge` + `normalizeSettings` instead.
- TypeScript 6: no `baseUrl` in `tsconfig.json`; use relative `paths` instead.

### Logging

Every service logs via a scoped logger:

```typescript
import { createLogger } from '../core/logger'

const log = createLogger('MyService')
log.info('Started', { detail: value })
log.warn('Degraded', { why: 'Bridge offline' })
log.error('Failed', new Error('...'), { context: '...' })
```

Logs rotate at 5 MB and persist to `%APPDATA%/jarvis-desktop/logs/main.log`. Unhandled errors and renderer logs are captured automatically. Minidumps (crash dumps) are written locally (no telemetry upload).

**View logs:**
```powershell
Get-Content "$env:APPDATA\jarvis-desktop\logs\main.log" -Tail 50
```

### Widget Architecture

Widgets have two parts:

1. **Metadata** (`packages/shared/src/widgets.ts`):
   ```typescript
   export const WIDGET_META: Record<WidgetType, WidgetMeta> = {
     clock: { title: 'Clock', category: 'System', ... },
     weather: { title: 'Weather', category: 'Data', ... },
     // ...
   }
   ```

2. **Renderer component** (`src/renderer/widgets/registry.tsx`):
   ```typescript
   export const WIDGET_REGISTRY: Record<WidgetType, React.ComponentType<WidgetProps>> = {
     clock: Clock,
     weather: Weather,
     // ...
   }
   ```

**Adding a widget:**
- Create `src/renderer/widgets/MyWidget.tsx`.
- Add metadata to `packages/shared/src/widgets.ts`.
- Register in `src/renderer/widgets/registry.tsx`.
- Widget config (per-instance state) persists in the `config` field of the layout JSON.

### Debug Flags & Testing

Run with these CLI args to enable test/debug modes:

| Flag | Effect |
| --- | --- |
| `--test-profile` | Load a minimal test widget layout (crypto + clock). |
| `--add-widget=<type>` | Auto-add a widget on startup (e.g., `--add-widget=weather`). |
| `--open-chat` | Open the chat panel on startup. |
| `--open-palette` | Open the command palette on startup. |
| `--test-notification` | Trigger a test notification toast. |

Example:
```powershell
npm run build
node_modules\.bin\electron.cmd . --test-profile --open-chat
```

### Verification Loop

Before committing, follow this sequence:

1. **Type-check:**
   ```powershell
   npm run typecheck
   ```
   Catches TS errors without emitting files.

2. **Tests:**
   ```powershell
   npm run test          # Vitest
   npm run bridge:test   # xunit (5 suites)
   ```

3. **Build:**
   ```powershell
   npm run build
   ```
   Outputs to `out/` (production Electron app).

4. **Run (detached):**
   ```powershell
   # Kill any running electron processes first
   taskkill /F /IM electron.exe
   
   # Start detached so the terminal can close
   Start-Process -FilePath "node_modules\.bin\electron.cmd" -ArgumentList "." -NoNewWindow
   ```

5. **Verify visually:**
   - Check the status strip appears.
   - Open the palette (`Ctrl+Space`).
   - Add a widget.
   - Open the AI chat (`Ctrl+Alt+C`) and test with a local model (Ollama) to avoid needing API keys.

6. **Check logs:**
   ```powershell
   Get-Content "$env:APPDATA\jarvis-desktop\logs\main.log" -Tail 100 | Select-String "ERROR|WARN"
   ```

## Version Pinning Warnings

**Do NOT upgrade these:**

- **Vite 8 or plugin-react 6:** electron-vite 5 is incompatible. Stick to **Vite 7 + @vitejs/plugin-react 5**.
- **Electron 44+:** Electron 43 uses Node 24.17, which is currently stable. Electron 44 uses Node 24.18 (pre-release). Test before upgrading.
- **Zod v5:** Uses `.default({})` chains and is incompatible with the current `normalizeSettings` pattern. Stick to **zod v4**.
- **TypeScript 7:** No `baseUrl` removal confirmed yet; stay on **TS6**.

Check pinned versions in `package.json`:
```json
{
  "devDependencies": {
    "vite": "^7.0.0",
    "electron-vite": "^5.0.0",
    "@vitejs/plugin-react": "^5.0.0",
    "zod": "^4.0.0",
    "typescript": "^6.0.0"
  }
}
```

## Health Checks

Run the data-source health check before shipping:

```powershell
node scripts/check-data-sources.mjs
```

This validates every crypto/news endpoint (Binance WS, Bybit REST, Open-Meteo, CoinDesk RSS, etc.) and reports status. Useful after network changes or if you suspect an endpoint is down.

## Troubleshooting Dev Issues

**HMR not reloading:**
- Restart `npm run dev`.
- Check that the dev server is running on http://localhost:5173 (printed in the terminal).

**"Module not found" errors:**
- Delete `node_modules` and `package-lock.json`, then run `npm install`.
- Check that `packages/shared` is correctly linked (should happen automatically via npm workspaces).

**Bridge won't start:**
- Ensure .NET 8 SDK is installed and in PATH: `dotnet --version`.
- Run `npm run bridge:build` manually.
- Check logs at `%APPDATA%/jarvis-desktop/logs/main.log` for bridge startup errors.

**Stale cached backend process:**
- Kill all `electron.exe` processes: `taskkill /F /IM electron.exe`.
- Verify with `Get-Process electron -ErrorAction SilentlyContinue`.
- Restart the dev server.

**Can't connect to Ollama:**
- Ensure Ollama is running (`ollama serve` in a terminal).
- Check that it's listening on `localhost:11434`.
- In the chat settings, set the base URL to `http://localhost:11434`.

---

For architectural deep-dives, see [docs/ARCHITECTURE.md](ARCHITECTURE.md). For user-facing features, see [USER-GUIDE.md](USER-GUIDE.md).
