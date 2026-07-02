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
import * as ai from './services/aiService'
import { chatWindowService } from './services/chatWindowService'
import { listConversations, getMessages, deleteConversation } from './services/chatStore'
import { registerCommand } from './services/commandRegistry'
import { bridge } from './services/bridge'
import { captureScreenPng } from './services/screenCapture'
import * as voice from './services/voiceService'
import { clipboard } from 'electron'
import type { MediaInfo } from '@shared/widgets'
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
  handle('ai:getConfig', () => ai.getConfigView())
  handle('ai:setKey', (provider, key) => ai.setKey(provider, key))
  handle('ai:clearKey', (provider) => ai.clearKey(provider))
  handle('ai:setActive', (provider, model) => ai.setActive(provider, model))
  handle('ai:setBaseUrl', (provider, baseUrl) => ai.setBaseUrl(provider, baseUrl))
  handle('ai:send', (request) => ai.send(request))
  handle('ai:cancel', (requestId) => ai.cancel(requestId))
  handle('chat:list', () => listConversations())
  handle('chat:messages', (conversationId) => getMessages(conversationId))
  handle('chat:delete', (conversationId) => {
    deleteConversation(conversationId)
    return listConversations()
  })
  handle('chat:hide', () => chatWindowService.hide())
  handle('media:get', async () => {
    if (!bridge.isUp()) return null
    try {
      return await bridge.request<MediaInfo | null>('media.get')
    } catch {
      return null
    }
  })
  handle('media:control', async (action) => {
    await bridge.request('media.control', { action })
  })
  handle('voice:trigger', () => void voice.trigger())
  handle('voice:stopSpeaking', () => voice.stopSpeaking())
  handle('voice:playbackDone', () => voice.notifyPlaybackDone())
}

function registerAiCommands(): void {
  registerCommand({
    id: 'chat.open',
    title: 'Open AI Chat',
    subtitle: 'Talk to JARVIS',
    keywords: 'ai chat assistant jarvis ask llm',
    run: () => chatWindowService.show()
  })
  registerCommand({
    id: 'ai.screen',
    title: 'Summarize My Screen',
    subtitle: 'Capture the screen and ask the AI about it',
    keywords: 'ai screen summarize vision capture what am i looking at',
    run: async () => {
      chatWindowService.show()
      const ack = await ai.send({
        conversationId: null,
        text: 'Summarize what is on my screen right now. Call out anything that needs my attention.',
        attach: 'screen'
      })
      chatWindowService.show(ack.conversationId)
    }
  })
  registerCommand({
    id: 'voice.trigger',
    title: 'Voice Command',
    subtitle: 'Listen for a spoken command',
    keywords: 'voice speak talk listen microphone stt',
    run: () => void voice.trigger()
  })
  registerCommand({
    id: 'ocr.screen',
    title: 'OCR Screen to Clipboard',
    subtitle: 'Read all text on screen and copy it',
    keywords: 'ocr text extract read screen copy recognize',
    run: async () => {
      const png = await captureScreenPng(2560) // OCR benefits from more pixels (engine cap 2600)
      const result = await bridge.request<{ text: string }>('ocr.image', {
        pngBase64: png.toString('base64')
      })
      clipboard.writeText(result.text)
      log.scope('ocr').info(`copied ${result.text.length} chars to clipboard`)
    }
  })
  registerCommand({
    id: 'ai.clipboard',
    title: 'Explain Clipboard',
    subtitle: 'Ask the AI about whatever you copied',
    keywords: 'ai clipboard explain paste understand',
    run: async () => {
      chatWindowService.show()
      const ack = await ai.send({
        conversationId: null,
        text: 'Explain the contents of my clipboard. If it is code, explain what it does and flag any bugs.',
        attach: 'clipboard'
      })
      chatWindowService.show(ack.conversationId)
    }
  })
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
    registerAiCommands()
    bridge.start()
    bridge.onEvent('media:changed', (payload) => {
      broadcast('media:changed', (payload as MediaInfo | null) ?? null)
    })
    initAppIndex()
    windowService.init()
    windowService.createOverlay()
    paletteService.init()
    chatWindowService.init()
    createTray()
    registerHotkeyAction({
      name: 'togglePalette',
      accelerator: () => getSettings().hotkeys.togglePalette,
      run: () => paletteService.toggle()
    })
    registerHotkeyAction({
      name: 'toggleChat',
      accelerator: () => getSettings().hotkeys.toggleChat,
      run: () => chatWindowService.toggle()
    })
    registerHotkeyAction({
      name: 'voiceTrigger',
      accelerator: () => getSettings().voice.hotkey,
      run: () => void voice.trigger()
    })
    voice.initVoice()
    initHotkeys()
    startSystemStats()

    // debug helpers: `electron . --open-chat` / `--open-palette` show a
    // surface right after boot (used by automated verification)
    if (process.argv.includes('--open-chat')) chatWindowService.show()
    if (process.argv.includes('--open-palette')) paletteService.show()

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
    chatWindowService.destroy()
    bridge.stop()
    closeDb()
  })
}
