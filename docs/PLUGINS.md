# JARVIS Desktop — Plugin Developer Guide

## Trust model — read this first

**Plugins are TRUSTED code.** A JARVIS plugin's `main.js` runs as plain
CommonJS inside the Electron **main process**, with the exact same
privileges as JARVIS itself: full filesystem access, full network access,
the ability to spawn processes, read the clipboard, etc. This is the same
trust model VS Code uses for extensions — there is **no sandbox**, **no
permission prompt**, and **no capability restriction** beyond the scoped
`api` object described below (and nothing stops a plugin from reaching past
`api` into raw Node/Electron modules — `require('electron')`,
`require('fs')`, and so on all work).

**Only install a plugin if you have read its source and trust its author.**
Do not install plugins from untrusted sources, and treat a plugin folder the
same way you'd treat an installed program, not a web page or a browser
extension.

## Where plugins live

```
%APPDATA%/jarvis-desktop/plugins/<id>/
  manifest.json
  main.js
```

The folder is created automatically on first boot if it doesn't exist. Open
it any time via the command palette → **"Open Plugins Folder"**
(`plugins.folder`).

## Installing a plugin

Copy the plugin's folder into the plugins directory above (so you end up
with `%APPDATA%/jarvis-desktop/plugins/<id>/manifest.json`), then **restart
JARVIS**. Plugins are only scanned and loaded at startup — there is no hot
reload.

To try the bundled examples, copy `plugins/examples/hello-jarvis` and/or
`plugins/examples/btc-round-number` from this repo into the plugins folder
(matching the directory name to the `id` in each `manifest.json`), then
restart.

## manifest.json schema

```jsonc
{
  "id": "hello-jarvis",       // required — /^[a-z0-9-]{2,32}$/, MUST equal the directory name
  "name": "Hello Jarvis",     // required — human-readable display name
  "version": "0.1.0",         // required — free-form version string
  "description": "...",       // required — one line, shown in logs / future settings UI
  "main": "main.js",          // required — entry file, relative to the plugin folder
  "author": "Your Name"       // optional
}
```

Validation happens at load time. A plugin is **skipped** (with a warning
logged) if:
- `manifest.json` is missing or is not valid JSON
- any required field is missing or the wrong type
- `id` doesn't match `/^[a-z0-9-]{2,32}$/`
- `id` doesn't match the plugin's directory name
- another already-loaded plugin has the same `id`
- the file named by `main` doesn't exist
- the entry module doesn't export a function named `activate`

A plugin whose `activate()` throws (sync or async) is logged and skipped —
it does not stop other plugins from loading.

## Lifecycle

1. At startup, after built-in commands are registered (see INTEGRATION
   notes below), JARVIS scans the plugins directory.
2. For each valid plugin, JARVIS builds a scoped `api` object (see below)
   and calls `activate(api)` on the plugin's exports. This may be `async`.
3. On app shutdown (`will-quit`), JARVIS calls each loaded plugin's
   `deactivate()`, if it exported one. Use this to clear
   `setInterval`/`setTimeout` handles and release any other resources —
   otherwise dangling timers can keep the process from exiting cleanly.

There is no reload/unload during a running session; changing plugin code
requires a JARVIS restart.

## The `main.js` contract

`main.js` (or whatever `manifest.main` names) is a **plain CommonJS**
module — no bundler, no TypeScript, no ESM `import`/`export` syntax:

```js
/** @param {import('@jarvis/plugin-sdk').JarvisPluginApi} api */
exports.activate = function activate(api) {
  // set up commands, timers, listeners...
}

exports.deactivate = function deactivate() {
  // optional — tear down timers/listeners
}
```

If you use an editor with TypeScript language support, add
`@jarvis/plugin-sdk` (this repo's `packages/plugin-sdk`) as a dev dependency
of your plugin project to get full autocomplete/JSDoc on `api` — it ships
types only, no runtime code.

## API surface (`JarvisPluginApi`)

The object passed to `activate(api)`:

### `api.registerCommand(cmd)`

Registers a command in the JARVIS command palette.

```ts
registerCommand(cmd: {
  id: string                                  // unique within your plugin
  title: string
  subtitle?: string
  keywords?: string                           // extra fuzzy-search synonyms
  run: () => void | Promise<void>
}): void
```

The command's palette id is auto-prefixed with `plugin.<your-plugin-id>.`,
so you never need to worry about colliding with another plugin's command
ids — just pick something unique within your own plugin. Your `keywords`
are automatically combined with your plugin's id and name so users can
always find your commands by searching for your plugin.

```js
api.registerCommand({
  id: 'sayHello',
  title: 'Hello from Plugin',
  subtitle: 'Says hi and speaks it aloud',
  keywords: 'greet hi',
  run: () => {
    api.notify({ kind: 'success', title: 'Hello!' })
  }
})
// registered internally as "plugin.hello-jarvis.sayHello"
```

### `api.notify(input)`

Raises a notification — persisted to the notification center, and shown as
a toast unless the user has Do Not Disturb on.

```ts
notify(input: {
  kind?: 'info' | 'success' | 'warn' | 'danger'  // default 'info'
  title: string
  body?: string
  openTarget?: string   // http(s) URL or filesystem path, opened on click
}): void
```

The notification's `source` is always forced to your plugin's `id` — you
cannot spoof another source.

```js
api.notify({ kind: 'warn', title: 'BTC crossed $65,000', body: 'Up from $64,900' })
```

### `api.storage`

Namespaced, persistent key/value storage backed by JARVIS's own SQLite kv
table. Keys are stored internally as `plugin:<your-plugin-id>:<key>` — you
cannot read or collide with another plugin's (or the host's own) keys.

```ts
storage: {
  get<T>(key: string): T | undefined
  set(key: string, value: unknown): void
}
```

```js
const last = api.storage.get('lastPrice') ?? 0
api.storage.set('lastPrice', 65123.4)
```

### `api.fetch`

The main process's global `fetch`. Plugins run in the main process, so this
is not subject to any renderer Content-Security-Policy — use it for any
outbound HTTP calls your plugin needs.

```js
const res = await api.fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd')
const data = await res.json()
```

### `api.log`

A scoped logger. Entries land in `%APPDATA%/jarvis-desktop/logs/main.log`
tagged with scope `plugin:<your-plugin-id>` — grep the log file for that
tag when debugging.

```ts
log: {
  info(message: string): void
  warn(message: string): void
  error(message: string): void
}
```

### `api.speak(text)`

Speaks `text` aloud through JARVIS's own TTS chain (Edge neural voice,
falling back to SAPI). Resolves once the audio has been dispatched.

```ts
speak(text: string): Promise<void>
```

```js
await api.speak('Plugins are online.')
```

### `api.version`

The running JARVIS app's version string (e.g. `"0.1.0"`).

## Debugging

- All plugin log output goes to `%APPDATA%/jarvis-desktop/logs/main.log`,
  scoped as `plugin:<your-plugin-id>` — e.g. lines look like
  `[plugin:btc-round-number] fetched price 65123.4`.
- Load failures (bad manifest, throwing `activate`, missing `main` file) are
  logged under scope `plugins` in the same file, with a reason.
- There is no separate plugin devtools; since plugins run in the main
  process, `console.log` also reaches the terminal JARVIS was launched from
  (when run un-packaged) in addition to the log file.
- Because there's no hot reload, the fastest debug loop is: edit `main.js`,
  restart JARVIS, check the log tail.

## Example plugins

Two working examples ship in `plugins/examples/`:

- **`hello-jarvis`** — the minimal "hello world": registers one command that
  raises a success notification and speaks a line of TTS.
- **`btc-round-number`** — a slightly more real plugin: polls the CoinGecko
  public API every 5 minutes via `api.fetch`, and notifies whenever BTC's
  price crosses a `$1,000` boundary since the last time it checked (state
  tracked in `api.storage`). Cleans up its interval in `deactivate()`.

Copy either folder into your plugins directory and restart JARVIS to try it
(see **Installing a plugin** above).
