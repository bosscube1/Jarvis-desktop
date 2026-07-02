import { app, shell } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import { createLogger } from '@main/core/logger'
import { kvGet, kvSet } from '@main/core/db'
import { registerCommand } from './commandRegistry'
import { notify } from './notificationService'
import { speak } from './ttsService'

/**
 * PluginHost — loads TRUSTED third-party plugins into the main process.
 *
 * Trust model: a plugin is plain CommonJS code that runs with full Node/OS
 * privileges (the same model VS Code uses for extensions) — there is no
 * sandbox and no capability restriction beyond the scoped `api` object we
 * hand it. Only plugins whose source the user has read and trusts should
 * ever be dropped into the plugins folder. See `docs/PLUGINS.md`.
 *
 * A plugin lives at `%APPDATA%/jarvis-desktop/plugins/<id>/` with a
 * `manifest.json` and a CommonJS entry file (`main.js` by default) exporting
 * `activate(api)` and, optionally, `deactivate()`.
 */

const log = createLogger('plugins')

const ID_PATTERN = /^[a-z0-9-]{2,32}$/

interface PluginManifest {
  id: string
  name: string
  version: string
  description: string
  main: string
  author?: string
}

interface LoadedPlugin {
  manifest: PluginManifest
  deactivate?: () => void | Promise<void>
}

/**
 * Structural mirror of `@jarvis/plugin-sdk`'s `JarvisPluginApi`. The SDK
 * package ships only a `.d.ts` (no build step / workspace linking in this
 * repo yet), so the shape is duplicated here rather than imported — keep the
 * two in sync when the API surface changes. See
 * `packages/plugin-sdk/src/index.d.ts` for the authoritative, documented
 * version plugin authors consume.
 */
interface JarvisPluginApi {
  registerCommand(cmd: {
    id: string
    title: string
    subtitle?: string
    keywords?: string
    run: () => void | Promise<void>
  }): void
  notify(input: {
    kind?: 'info' | 'success' | 'warn' | 'danger'
    title: string
    body?: string
    openTarget?: string
  }): void
  storage: {
    get<T>(key: string): T | undefined
    set(key: string, value: unknown): void
  }
  fetch: typeof fetch
  log: {
    info(m: string): void
    warn(m: string): void
    error(m: string): void
  }
  speak(text: string): Promise<void>
  version: string
}

const loaded = new Map<string, LoadedPlugin>()

// Vite statically analyzes and rewrites `require(...)` calls it can see at
// bundle time, which would break loading a plugin's entry file from an
// arbitrary absolute path chosen at runtime. Routing the lookup through
// `eval` hides it from Vite's static analysis so this stays a genuine,
// dynamic Node `require` in the bundled main process (which electron-vite
// still emits as CJS).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const requirePlugin: NodeRequire = eval('require')

function pluginsDir(): string {
  return path.join(app.getPath('userData'), 'plugins')
}

function isValidManifest(value: unknown): value is PluginManifest {
  if (!value || typeof value !== 'object') return false
  const m = value as Record<string, unknown>
  return (
    typeof m.id === 'string' &&
    typeof m.name === 'string' &&
    typeof m.version === 'string' &&
    typeof m.description === 'string' &&
    typeof m.main === 'string'
  )
}

function readManifest(dir: string, dirName: string): PluginManifest | null {
  const manifestPath = path.join(dir, 'manifest.json')
  if (!fs.existsSync(manifestPath)) {
    log.warn(`"${dirName}" has no manifest.json — skipping`)
    return null
  }
  let raw: unknown
  try {
    raw = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
  } catch (err) {
    log.warn(`"${dirName}" manifest.json is invalid JSON — skipping (${String(err)})`)
    return null
  }
  if (!isValidManifest(raw)) {
    log.warn(`"${dirName}" manifest.json is missing required fields — skipping`)
    return null
  }
  if (!ID_PATTERN.test(raw.id)) {
    log.warn(`"${dirName}" manifest id "${raw.id}" does not match /^[a-z0-9-]{2,32}$/ — skipping`)
    return null
  }
  if (raw.id !== dirName) {
    log.warn(`"${dirName}" manifest id "${raw.id}" does not match its directory name — skipping`)
    return null
  }
  return raw
}

/** Builds the scoped API object a single plugin receives. */
function buildApi(manifest: PluginManifest): JarvisPluginApi {
  const pluginLog = createLogger(`plugin:${manifest.id}`)
  return {
    registerCommand(cmd) {
      registerCommand({
        id: `plugin.${manifest.id}.${cmd.id}`,
        title: cmd.title,
        subtitle: cmd.subtitle,
        keywords: [cmd.keywords, manifest.id, manifest.name].filter(Boolean).join(' '),
        run: cmd.run
      })
    },
    notify(input) {
      notify({
        kind: input.kind,
        title: input.title,
        body: input.body,
        openTarget: input.openTarget,
        source: manifest.id
      })
    },
    storage: {
      get<T>(key: string): T | undefined {
        return kvGet<T>(`plugin:${manifest.id}:${key}`)
      },
      set(key: string, value: unknown): void {
        kvSet(`plugin:${manifest.id}:${key}`, value)
      }
    },
    fetch,
    log: {
      info: (m: string) => pluginLog.info(m),
      warn: (m: string) => pluginLog.warn(m),
      error: (m: string) => pluginLog.error(m)
    },
    speak: async (text: string) => {
      await speak(text)
    },
    version: app.getVersion()
  }
}

/**
 * Scans the plugins directory (creating it if missing), validates and loads
 * every plugin found, and calls `activate(api)` on each. Invalid plugins are
 * skipped with a logged warning; a plugin whose `activate` throws does not
 * prevent other plugins from loading. Also registers the host's own
 * "Open Plugins Folder" palette command.
 */
export async function loadPlugins(): Promise<void> {
  const dir = pluginsDir()
  fs.mkdirSync(dir, { recursive: true })

  registerCommand({
    id: 'plugins.folder',
    title: 'Open Plugins Folder',
    subtitle: 'View installed JARVIS plugins',
    keywords: 'plugins folder extensions open explorer',
    run: () => void shell.openPath(dir)
  })

  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch (err) {
    log.error(`failed to read plugins directory: ${String(err)}`)
    return
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const dirName = entry.name
    const pluginDir = path.join(dir, dirName)

    const manifest = readManifest(pluginDir, dirName)
    if (!manifest) continue

    if (loaded.has(manifest.id)) {
      log.warn(`plugin id "${manifest.id}" already loaded — skipping duplicate at "${dirName}"`)
      continue
    }

    const entryPath = path.join(pluginDir, manifest.main)
    if (!fs.existsSync(entryPath)) {
      log.warn(`"${manifest.id}" main file "${manifest.main}" does not exist — skipping`)
      continue
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const mod = requirePlugin(entryPath) as {
        activate?: (api: JarvisPluginApi) => void | Promise<void>
        deactivate?: () => void | Promise<void>
      }
      if (typeof mod.activate !== 'function') {
        log.warn(`"${manifest.id}" does not export activate() — skipping`)
        continue
      }
      const api = buildApi(manifest)
      await mod.activate(api)
      loaded.set(manifest.id, { manifest, deactivate: mod.deactivate })
      log.info(`loaded "${manifest.id}" v${manifest.version}`)
    } catch (err) {
      log.error(`"${manifest.id}" failed to load: ${String(err)}`)
    }
  }
}

/** Calls `deactivate()` on every loaded plugin (best-effort — errors are logged, not thrown). */
export async function disposePlugins(): Promise<void> {
  for (const { manifest, deactivate } of loaded.values()) {
    if (!deactivate) continue
    try {
      await deactivate()
    } catch (err) {
      log.warn(`"${manifest.id}" deactivate() failed: ${String(err)}`)
    }
  }
  loaded.clear()
}

/** Summaries of currently loaded plugins, for a future settings UI. */
export function listPlugins(): Array<Pick<PluginManifest, 'id' | 'name' | 'version' | 'description'>> {
  return [...loaded.values()].map(({ manifest }) => ({
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    description: manifest.description
  }))
}
