import { ipcMain, BrowserWindow } from 'electron'
import type { RpcContracts, EventContracts } from '@shared/ipc'
import { createLogger } from './logger'

/**
 * Thin typed wrappers over ipcMain so every handler and broadcast is checked
 * against the shared contract at compile time.
 */

const log = createLogger('ipc')

export function handle<K extends keyof RpcContracts>(
  channel: K,
  handler: (
    ...args: RpcContracts[K]['args']
  ) => RpcContracts[K]['result'] | Promise<RpcContracts[K]['result']>
): void {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return await handler(...(args as RpcContracts[K]['args']))
    } catch (err) {
      log.error(`${channel} failed: ${String(err)}`)
      throw err
    }
  })
}

export function broadcast<K extends keyof EventContracts>(
  channel: K,
  payload: EventContracts[K]
): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(channel, payload)
    }
  }
}
