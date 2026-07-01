import os from 'node:os'
import type { SystemStats } from '@shared/ipc'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'

/**
 * Lightweight system stats sampler for the status strip.
 *
 * CPU utilisation is derived from os.cpus() tick deltas between samples —
 * no native modules, negligible cost. The sampler only runs while something
 * is listening (i.e. the overlay is visible), which keeps idle CPU at ~0%.
 */

const log = createLogger('stats')
const INTERVAL_MS = 2000

type CpuTimes = { idle: number; total: number }

function readCpuTimes(): CpuTimes {
  let idle = 0
  let total = 0
  for (const cpu of os.cpus()) {
    idle += cpu.times.idle
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq
  }
  return { idle, total }
}

let timer: NodeJS.Timeout | null = null
let last: CpuTimes | null = null

function sample(): SystemStats {
  const now = readCpuTimes()
  let cpuPct = 0
  if (last) {
    const totalDelta = now.total - last.total
    const idleDelta = now.idle - last.idle
    cpuPct = totalDelta > 0 ? Math.max(0, Math.min(100, (1 - idleDelta / totalDelta) * 100)) : 0
  }
  last = now

  const memTotal = os.totalmem()
  const memFree = os.freemem()
  const memUsed = memTotal - memFree

  return {
    cpuPct: Math.round(cpuPct * 10) / 10,
    memUsedPct: Math.round((memUsed / memTotal) * 1000) / 10,
    memUsedGb: Math.round((memUsed / 1024 ** 3) * 10) / 10,
    memTotalGb: Math.round((memTotal / 1024 ** 3) * 10) / 10,
    uptimeSec: Math.round(os.uptime())
  }
}

export function startSystemStats(): void {
  if (timer) return
  last = readCpuTimes()
  timer = setInterval(() => {
    broadcast('system:stats', sample())
  }, INTERVAL_MS)
  timer.unref()
  log.info('sampler started')
}

export function stopSystemStats(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
    last = null
    log.info('sampler stopped')
  }
}
