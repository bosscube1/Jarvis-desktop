import type { JarvisApi } from '@shared/ipc'

/**
 * Typed access to the preload bridge, plus a renderer-side logger that
 * flows into the main-process structured log.
 */

export const jarvis: JarvisApi = window.jarvis

export function createUiLogger(scope: string): {
  debug: (m: string) => void
  info: (m: string) => void
  warn: (m: string) => void
  error: (m: string) => void
} {
  const write = (level: 'debug' | 'info' | 'warn' | 'error', message: string): void => {
    void jarvis.invoke('log:write', { level, scope, message }).catch(() => {
      // logging must never throw into UI code
    })
  }
  return {
    debug: (m) => write('debug', m),
    info: (m) => write('info', m),
    warn: (m) => write('warn', m),
    error: (m) => write('error', m)
  }
}
