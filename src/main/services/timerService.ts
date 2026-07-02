import { randomUUID } from 'node:crypto'
import { createLogger } from '@main/core/logger'

/**
 * Simple named timers for voice commands ("set a timer for 5 minutes").
 * Completion announcements are injected by the voice service (TTS) —
 * and will also raise toasts once the notification center (M7) lands.
 */

const log = createLogger('timers')

export interface ActiveTimer {
  id: string
  label: string
  endsAt: number
}

type TimerDoneHandler = (timer: ActiveTimer) => void

const timers = new Map<string, { timer: ActiveTimer; handle: NodeJS.Timeout }>()
let onDone: TimerDoneHandler = () => {}

export function setTimerDoneHandler(handler: TimerDoneHandler): void {
  onDone = handler
}

export function startTimer(durationMs: number, label: string): ActiveTimer {
  const timer: ActiveTimer = {
    id: randomUUID(),
    label,
    endsAt: Date.now() + durationMs
  }
  const handle = setTimeout(() => {
    timers.delete(timer.id)
    log.info(`timer done: ${label}`)
    onDone(timer)
  }, durationMs)
  timers.set(timer.id, { timer, handle })
  log.info(`timer set: ${label} (${Math.round(durationMs / 1000)}s)`)
  return timer
}

export function cancelAllTimers(): number {
  const count = timers.size
  for (const { handle } of timers.values()) clearTimeout(handle)
  timers.clear()
  return count
}

export function listTimers(): ActiveTimer[] {
  return [...timers.values()].map((t) => t.timer)
}
