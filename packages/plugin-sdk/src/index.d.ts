/**
 * @jarvis/plugin-sdk — public type declarations for JARVIS Desktop plugins.
 *
 * TRUST MODEL: plugins are TRUSTED code that runs inside the Electron main
 * process with full Node/OS privileges (the same model VS Code uses for
 * extensions). There is no sandbox, no permission prompt, and no capability
 * restriction — a plugin can do anything the JARVIS process can do. Only
 * install plugins whose source you have read and trust. See
 * `docs/PLUGINS.md` for the full developer guide.
 *
 * A plugin is a directory at `%APPDATA%/jarvis-desktop/plugins/<id>/`
 * containing:
 *   - `manifest.json` — a {@link PluginManifest}
 *   - `main.js` (or whatever `manifest.main` names) — a CommonJS module
 *     exporting an `activate` function and, optionally, a `deactivate`
 *     function:
 *
 *     ```js
 *     // main.js
 *     /** @param {import('@jarvis/plugin-sdk').JarvisPluginApi} api *\/
 *     exports.activate = function activate(api) {
 *       api.registerCommand({
 *         id: 'hello',
 *         title: 'Hello from Plugin',
 *         run: () => api.notify({ kind: 'success', title: 'Hi!' })
 *       })
 *     }
 *
 *     exports.deactivate = function deactivate() {
 *       // clean up timers/listeners here
 *     }
 *     ```
 *
 * `activate(api)` is called once, right after JARVIS loads and validates the
 * plugin's manifest (before hotkeys are registered). `deactivate()` is
 * called once on app shutdown (`will-quit`), if the plugin exported one —
 * use it to clear intervals/timeouts and release any resources so the
 * process can exit cleanly.
 */

/** manifest.json shape — one per plugin directory. */
export interface PluginManifest {
  /**
   * Stable identifier. Must match `/^[a-z0-9-]{2,32}$/` AND equal the name
   * of the plugin's directory under the plugins folder (both are validated
   * at load time; mismatches are skipped with a logged warning).
   */
  id: string
  /** Human-readable name shown in notifications, logs, and any future settings UI. */
  name: string
  /** Semver-ish version string, shown in `listPlugins()`. */
  version: string
  /** One-line description of what the plugin does. */
  description: string
  /** Entry file, relative to the plugin directory. Almost always `"main.js"`. */
  main: string
  /** Optional author name/handle. */
  author?: string
}

/** Kinds accepted by {@link JarvisPluginApi.notify}. Mirrors the app's global notification kinds. */
export type JarvisNotifyKind = 'info' | 'success' | 'warn' | 'danger'

/** Input to {@link JarvisPluginApi.notify}. `source` is not accepted here — the host always forces it to the plugin's id. */
export interface JarvisNotifyInput {
  kind?: JarvisNotifyKind
  title: string
  body?: string
  /** http(s) URL opened in the browser, or a filesystem path revealed in Explorer, when the user clicks the notification. */
  openTarget?: string
}

/** Input to {@link JarvisPluginApi.registerCommand}. */
export interface JarvisCommandInput {
  /**
   * Command id, unique within this plugin. The host auto-prefixes it with
   * `plugin.<pluginId>.` before registering — do not include that prefix
   * yourself, and do not worry about colliding with other plugins' ids.
   */
  id: string
  /** Title shown in the command palette. */
  title: string
  /** Optional subtitle/description shown under the title. */
  subtitle?: string
  /**
   * Extra search text (synonyms) for fuzzy matching. The host appends the
   * plugin id to whatever you pass so a plugin's commands are always
   * findable by its own name too.
   */
  keywords?: string
  /** Invoked when the user runs the command from the palette (or, later, voice). */
  run: () => void | Promise<void>
}

/**
 * Namespaced key/value storage for a plugin. Backed by the app's SQLite kv
 * table under keys of the form `plugin:<pluginId>:<key>` — plugins never see
 * or collide with each other's keys, or the host's own settings.
 */
export interface JarvisPluginStorage {
  /** Reads a previously-stored value. Returns `undefined` if the key has never been set. */
  get<T>(key: string): T | undefined
  /** Stores a JSON-serializable value under `key`. */
  set(key: string, value: unknown): void
}

/** Scoped logger handed to each plugin; entries are tagged `plugin:<pluginId>` in `%APPDATA%/jarvis-desktop/logs`. */
export interface JarvisPluginLog {
  info(message: string): void
  warn(message: string): void
  error(message: string): void
}

/**
 * The API object passed to `activate(api)`. Every capability a plugin has
 * flows through this object — there is no ambient access to JARVIS
 * internals beyond what standard Node/Electron APIs already allow (which,
 * per the trust model above, is everything).
 */
export interface JarvisPluginApi {
  /** Registers a palette command scoped to this plugin. See {@link JarvisCommandInput}. */
  registerCommand(cmd: JarvisCommandInput): void

  /**
   * Raises a notification (persisted to the notification center, and shown
   * as a toast unless Do Not Disturb is on). The notification's `source` is
   * always forced to this plugin's id, regardless of what you pass.
   */
  notify(input: JarvisNotifyInput): void

  /** Namespaced persistent key/value storage for this plugin. */
  storage: JarvisPluginStorage

  /**
   * The main process's global `fetch` (Node's built-in `undici`-backed
   * implementation). Plugins run in the main process, so this is not
   * subject to any renderer CSP.
   */
  fetch: typeof fetch

  /** Scoped logger — writes to `%APPDATA%/jarvis-desktop/logs` under scope `plugin:<pluginId>`. */
  log: JarvisPluginLog

  /** Speaks `text` aloud through JARVIS's TTS chain (Edge neural voice, falling back to SAPI). Resolves once the audio has been dispatched. */
  speak(text: string): Promise<void>

  /** The running JARVIS app's version string (`app.getVersion()`). */
  version: string
}

/**
 * A plugin's entry module must export a function named `activate` matching
 * this signature. Called once after the plugin's manifest is validated and
 * its scoped {@link JarvisPluginApi} is constructed.
 */
export declare function activate(api: JarvisPluginApi): void | Promise<void>

/**
 * A plugin's entry module may optionally export a function named
 * `deactivate`, called once during app shutdown. Use it to clear
 * intervals/timeouts/listeners so the process can exit cleanly.
 */
export declare function deactivate(): void | Promise<void>
