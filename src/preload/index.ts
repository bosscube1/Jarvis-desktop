import { contextBridge, ipcRenderer } from 'electron'
import {
  RPC_CHANNELS,
  EVENT_CHANNELS,
  type JarvisApi,
  type Surface
} from '@shared/ipc'

/**
 * Preload — the only bridge between renderer and main.
 *
 * Deliberately dependency-free and sandbox-compatible. Channels are checked
 * against the shared contract allowlist at runtime, so a compromised
 * renderer cannot invoke arbitrary IPC.
 */

const rpcAllowed = new Set<string>(RPC_CHANNELS)
const eventAllowed = new Set<string>(EVENT_CHANNELS)

function currentSurface(): Surface {
  // Preload runs in the renderer context; `location` exists but this file is
  // typechecked without DOM libs, hence the structural cast.
  const { location } = globalThis as unknown as { location: { search: string } }
  const value = new URLSearchParams(location.search).get('surface')
  const surfaces: Surface[] = ['overlay', 'palette', 'settings', 'chat', 'toasts']
  return surfaces.includes(value as Surface) ? (value as Surface) : 'overlay'
}

const api: JarvisApi = {
  invoke: (channel, ...args) => {
    if (!rpcAllowed.has(channel)) {
      return Promise.reject(new Error(`IPC channel not allowed: ${channel}`))
    }
    return ipcRenderer.invoke(channel, ...args)
  },
  on: (channel, listener) => {
    if (!eventAllowed.has(channel)) {
      throw new Error(`IPC event not allowed: ${channel}`)
    }
    const wrapped = (_e: Electron.IpcRendererEvent, payload: unknown): void =>
      listener(payload as Parameters<typeof listener>[0])
    ipcRenderer.on(channel, wrapped)
    return () => ipcRenderer.removeListener(channel, wrapped)
  },
  surface: currentSurface()
}

contextBridge.exposeInMainWorld('jarvis', api)
