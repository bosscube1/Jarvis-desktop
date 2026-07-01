import log from 'electron-log/main'
import { app, crashReporter } from 'electron'
import path from 'node:path'

/**
 * Structured logging + crash handling.
 *
 * - electron-log with 5 MB rotation into %APPDATA%/jarvis-desktop/logs
 * - scoped loggers per subsystem (`createLogger('crypto')` → "[crypto] ...")
 * - unhandled exceptions/rejections logged, app keeps running where safe
 * - local minidumps via crashReporter (never uploaded)
 */

let initialized = false

export function initLogging(): void {
  if (initialized) return
  initialized = true

  log.transports.file.resolvePathFn = (variables) =>
    path.join(app.getPath('userData'), 'logs', variables.fileName ?? 'main.log')
  log.transports.file.maxSize = 5 * 1024 * 1024
  log.transports.file.format = '[{y}-{m}-{d} {h}:{i}:{s}.{ms}] [{level}] {scope} {text}'
  log.transports.console.format = '[{h}:{i}:{s}.{ms}] [{level}] {scope} {text}'
  // Renderer logs flow through our typed IPC channel instead of electron-log's
  // own bridge, so the preload can stay dependency-free.
  log.initialize({ preload: false })

  log.errorHandler.startCatching({
    showDialog: false,
    onError({ error }) {
      log.scope('crash').error(error)
    }
  })

  crashReporter.start({
    uploadToServer: false,
    compress: true
  })

  log.scope('boot').info(
    `JARVIS Desktop ${app.getVersion()} — electron ${process.versions.electron}, node ${process.versions.node}, chrome ${process.versions.chrome}`
  )
}

export type Logger = ReturnType<typeof log.scope>

export function createLogger(scope: string): Logger {
  return log.scope(scope)
}
