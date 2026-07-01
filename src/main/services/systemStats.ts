import os from 'node:os'
import { execFile } from 'node:child_process'
import type { SystemStats } from '@shared/ipc'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'

/**
 * Lightweight system stats sampler for the status strip + system widget.
 *
 * CPU utilisation is derived from os.cpus() tick deltas between samples —
 * no native modules, negligible cost. GPU stats come from `nvidia-smi` every
 * other sample when available (~20 ms of a helper exe); disabled permanently
 * after the first failure so non-NVIDIA machines pay nothing. Network rates
 * arrive with the C# bridge (M4) where PerformanceCounter is free.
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

/* ---- GPU via nvidia-smi ------------------------------------------------ */

let gpuAvailable = true
let gpuBusy = false
let gpu: { pct: number; memUsedMb: number; memTotalMb: number } | null = null

function sampleGpu(): void {
  if (!gpuAvailable || gpuBusy) return
  gpuBusy = true
  execFile(
    'nvidia-smi',
    ['--query-gpu=utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits'],
    { windowsHide: true, timeout: 5000 },
    (err, stdout) => {
      gpuBusy = false
      if (err) {
        gpuAvailable = false
        gpu = null
        log.info('nvidia-smi unavailable — GPU stats disabled')
        return
      }
      const [pct, used, total] = stdout.trim().split(',').map((v) => Number(v.trim()))
      if ([pct, used, total].every(Number.isFinite)) {
        gpu = { pct, memUsedMb: used, memTotalMb: total }
      }
    }
  )
}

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
    uptimeSec: Math.round(os.uptime()),
    ...(gpu
      ? { gpuPct: gpu.pct, gpuMemUsedMb: gpu.memUsedMb, gpuMemTotalMb: gpu.memTotalMb }
      : {})
  }
}

export function startSystemStats(): void {
  if (timer) return
  last = readCpuTimes()
  sampleGpu()
  let tick = 0
  timer = setInterval(() => {
    if (tick++ % 2 === 0) sampleGpu()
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
