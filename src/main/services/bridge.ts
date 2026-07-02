import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import { createLogger } from '@main/core/logger'

/**
 * Client for the JarvisBridge C# sidecar (line-delimited JSON-RPC on stdio).
 *
 * - lazily spawned, auto-restarts with backoff on crash (max 5 in a row,
 *   counter resets after a minute of uptime)
 * - request(): id-matched promises with per-call timeout
 * - onEvent(): bridge push events ("media:changed", …)
 * - everything degrades gracefully when the exe is missing (dev before
 *   `npm run bridge:build`) — requests reject, isUp() is false.
 */

const log = createLogger('bridge')

const REQUEST_TIMEOUT_MS = 15_000
const MAX_CONSECUTIVE_RESTARTS = 5

interface Pending {
  resolve: (value: unknown) => void
  reject: (err: Error) => void
  timer: NodeJS.Timeout
}

type EventHandler = (payload: unknown) => void

class Bridge {
  private proc: ChildProcessWithoutNullStreams | null = null
  private pending = new Map<number, Pending>()
  private nextId = 1
  private restarts = 0
  private startedAt = 0
  private stopped = false
  private handlers = new Map<string, Set<EventHandler>>()

  private exePath(): string {
    if (app.isPackaged) {
      return path.join(process.resourcesPath, 'bridge', 'JarvisBridge.exe')
    }
    return path.join(
      app.getAppPath(),
      'bridge',
      'JarvisBridge',
      'bin',
      'Release',
      'net8.0-windows10.0.19041.0',
      'JarvisBridge.exe'
    )
  }

  start(): void {
    if (this.proc || this.stopped) return
    const exe = this.exePath()
    if (!existsSync(exe)) {
      log.warn(`bridge exe not found at ${exe} — run "npm run bridge:build"; native features disabled`)
      return
    }

    const proc = spawn(exe, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    this.proc = proc
    this.startedAt = Date.now()

    const lines = createInterface({ input: proc.stdout })
    lines.on('line', (line) => this.onLine(line))
    proc.stderr.on('data', (chunk: Buffer) => {
      log.warn(`stderr: ${chunk.toString().trim()}`)
    })
    proc.on('exit', (code) => {
      log.warn(`exited with code ${code}`)
      this.proc = null
      for (const [, pending] of this.pending) {
        clearTimeout(pending.timer)
        pending.reject(new Error('bridge process exited'))
      }
      this.pending.clear()
      if (this.stopped) return
      if (Date.now() - this.startedAt > 60_000) this.restarts = 0
      if (this.restarts < MAX_CONSECUTIVE_RESTARTS) {
        const delay = 500 * 2 ** this.restarts
        this.restarts++
        setTimeout(() => this.start(), delay).unref()
      } else {
        log.error('too many bridge crashes — giving up until app restart')
      }
    })
    log.info(`spawned ${exe} (pid ${proc.pid})`)
  }

  private onLine(line: string): void {
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(line) as Record<string, unknown>
    } catch {
      log.warn(`unparseable line: ${line.slice(0, 200)}`)
      return
    }

    if (typeof parsed.event === 'string') {
      if (parsed.event === 'bridge:warning') {
        log.warn(String((parsed.payload as { message?: string })?.message ?? 'unknown warning'))
      }
      for (const handler of this.handlers.get(parsed.event) ?? []) {
        try {
          handler(parsed.payload)
        } catch (err) {
          log.error(`event handler for ${parsed.event} threw: ${String(err)}`)
        }
      }
      return
    }

    const id = parsed.id as number
    const pending = this.pending.get(id)
    if (!pending) return
    this.pending.delete(id)
    clearTimeout(pending.timer)
    if (parsed.error !== undefined && parsed.error !== null) {
      pending.reject(new Error(String(parsed.error)))
    } else {
      pending.resolve(parsed.result)
    }
  }

  isUp(): boolean {
    return this.proc !== null
  }

  request<T>(method: string, params?: Record<string, unknown>, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
    if (!this.proc) {
      this.start()
      if (!this.proc) return Promise.reject(new Error('bridge unavailable'))
    }
    const id = this.nextId++
    const payload = JSON.stringify({ id, method, ...(params ? { params } : {}) })
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`bridge request ${method} timed out`))
      }, timeoutMs)
      timer.unref()
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer })
      this.proc!.stdin.write(payload + '\n', (err) => {
        if (err) {
          this.pending.delete(id)
          clearTimeout(timer)
          reject(err)
        }
      })
    })
  }

  onEvent(event: string, handler: EventHandler): () => void {
    let set = this.handlers.get(event)
    if (!set) {
      set = new Set()
      this.handlers.set(event, set)
    }
    set.add(handler)
    return () => set.delete(handler)
  }

  stop(): void {
    this.stopped = true
    this.proc?.kill()
    this.proc = null
  }
}

export const bridge = new Bridge()
