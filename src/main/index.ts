import { app } from 'electron'
import { initLogging, createLogger } from './core/logger'
import { closeDb } from './core/db'
import { getSettings, updateSettings } from './core/settingsStore'
import { handle, broadcast } from './core/ipc'
import { windowService } from './services/windowService'
import { createTray, destroyTray } from './services/trayService'
import { initHotkeys, disposeHotkeys, registerHotkeyAction } from './services/hotkeyService'
import { startSystemStats, stopSystemStats } from './services/systemStats'
import { paletteService } from './services/paletteService'
import { registerBuiltInCommands } from './services/commandRegistry'
import { initAppIndex } from './services/appIndex'
import { listWidgets, saveWidgets, registerWidgetCommands } from './services/widgetStore'
import { geocode, getWeather } from './services/weatherService'
import log from 'electron-log/main'

/**
 * JARVIS Desktop — main process entry.
 *
 * Boot order: logging → single-instance lock → settings (opens db) →
 * IPC handlers → overlay window → tray → hotkeys → stats sampler.
 */

// A transparent always-on-top overlay must never trigger Windows' occlusion
// throttling heuristics against itself.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  main()
}

function registerIpc(): void {
  handle('app:info', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    platform: process.platform
  }))
  handle('settings:get', () => getSettings())
  handle('settings:update', (patch) => {
    const next = updateSettings(patch)
    broadcast('settings:changed', next)
    return next
  })
  handle('overlay:getState', () => windowService.getState())
  handle('overlay:setInteractive', (interactive) => windowService.setInteractive(interactive))
  handle('overlay:togglePinned', () => windowService.togglePinnedInteractive())
  handle('overlay:toggle', () => windowService.toggleOverlay())
  handle('log:write', (entry) => {
    log.scope(`ui:${entry.scope}`)[entry.level](entry.message)
  })
  handle('palette:query', (text) => paletteService.query(text))
  handle('palette:execute', (id) => paletteService.execute(id))
  handle('palette:hide', () => paletteService.hide())
  handle('widgets:list', () => listWidgets())
  handle('widgets:save', (instances) => saveWidgets(instances))
  handle('weather:geocode', (query) => geocode(query))
  handle('weather:get', (lat, lon) => getWeather(lat, lon))
}

function main(): void {
  app.on('second-instance', () => {
    // Re-launching the app acts as "show the overlay".
    const state = windowService.getState()
    if (!state.visible) windowService.toggleOverlay()
  })

  void app.whenReady().then(() => {
    initLogging()
    const bootLog = createLogger('boot')

    app.setAppUserModelId('dev.harry.jarvis-desktop')

    registerIpc()
    registerBuiltInCommands()
    registerWidgetCommands()
    initAppIndex()
    windowService.init()
    windowService.createOverlay()
    paletteService.init()
    createTray()
    registerHotkeyAction({
      name: 'togglePalette',
      accelerator: () => getSettings().hotkeys.togglePalette,
      run: () => paletteService.toggle()
    })
    initHotkeys()
    startSystemStats()

    bootLog.info('all systems nominal')
  })

  // Tray app: never quit when windows close.
  app.on('window-all-closed', () => {
    /* keep running in tray */
  })

  app.on('will-quit', () => {
    disposeHotkeys()
    stopSystemStats()
    destroyTray()
    paletteService.destroy()
    closeDb()
  })
}
