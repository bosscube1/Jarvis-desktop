import { app } from 'electron'
import { initLogging, createLogger } from './core/logger'
import { closeDb } from './core/db'
import { getSettings, updateSettings, onSettingsChanged } from './core/settingsStore'
import { handle, broadcast } from './core/ipc'
import { windowService } from './services/windowService'
import { createTray, destroyTray } from './services/trayService'
import { initHotkeys, disposeHotkeys, registerHotkeyAction } from './services/hotkeyService'
import { startSystemStats, stopSystemStats } from './services/systemStats'
import { paletteService } from './services/paletteService'
import { registerBuiltInCommands } from './services/commandRegistry'
import { initAppIndex } from './services/appIndex'
import { listWidgets, saveWidgets, registerWidgetCommands, addWidgetByType } from './services/widgetStore'
import { geocode, getWeather } from './services/weatherService'
import * as ai from './services/aiService'
import { chatWindowService } from './services/chatWindowService'
import { listConversations, getMessages, deleteConversation } from './services/chatStore'
import { registerCommand } from './services/commandRegistry'
import { bridge } from './services/bridge'
import { captureScreenPng } from './services/screenCapture'
import * as voice from './services/voiceService'
import * as crypto from './services/cryptoService'
import { getNews } from './services/newsService'
import * as notifications from './services/notificationService'
import { toastWindowService } from './services/toastWindowService'
import { initDownloadsWatcher, disposeDownloadsWatcher } from './services/downloadsWatcher'
import { registerWorkspaceCommands } from './services/workspaceService'
import { settingsWindowService } from './services/settingsWindowService'
import { loadPlugins, disposePlugins } from './services/pluginHost'
import { shell } from 'electron'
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

// --test-profile: run against an isolated userData dir (fresh settings/db,
// own single-instance lock) so automated verification never touches the
// real profile.
if (process.argv.includes('--test-profile')) {
  app.setPath('userData', `${app.getPath('temp')}\\jarvis-test-profile`)
}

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
  handle('crypto:getConfig', () => crypto.getCryptoConfig())
  handle('crypto:setConfig', (config) => crypto.setCryptoConfig(config))
  handle('crypto:klines', (symbol, interval, limit) => crypto.fetchKlines(symbol, interval, limit))
  handle('crypto:summary', () => crypto.engine.summary())
  handle('crypto:alerts:list', () => crypto.listAlerts())
  handle('crypto:alerts:add', (symbol, direction, price) => crypto.addAlert(symbol, direction, price))
  handle('crypto:alerts:remove', (id) => crypto.removeAlert(id))
  handle('crypto:subscribe', () => crypto.engine.subscribe())
  handle('crypto:unsubscribe', () => crypto.engine.unsubscribe())
  handle('crypto:kline:subscribe', (symbol, interval) => crypto.engine.subscribeKline(symbol, interval))
  handle('crypto:kline:unsubscribe', (symbol, interval) => crypto.engine.unsubscribeKline(symbol, interval))
  handle('news:get', () => getNews())
  handle('shell:open', (url) => {
    if (!/^https?:\/\//i.test(url)) throw new Error('only http(s) URLs may be opened')
    void shell.openExternal(url)
  })
  handle('notify:list', () => notifications.listNotifications())
  handle('notify:markAllRead', () => notifications.markAllRead())
  handle('notify:clear', () => notifications.clearAll())
  handle('notify:unreadCount', () => notifications.unreadCount())
  handle('notify:open', (target) => notifications.openTarget(target))
  handle('toasts:empty', () => toastWindowService.hide())
  handle('toasts:setInteractive', (interactive) => toastWindowService.setInteractive(interactive))
  handle('settings:show', () => settingsWindowService.show())
  handle('settings:hide', () => settingsWindowService.hide())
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
    id: 'settings.open',
    title: 'Open Settings',
    keywords: 'settings preferences options configure appearance hotkeys',
    run: () => settingsWindowService.show()
  })
  registerCommand({
    id: 'notify.dnd',
    title: 'Toggle Do Not Disturb',
    subtitle: 'Silence toasts (still collected in the center)',
    keywords: 'dnd quiet focus mute notifications disturb silence',
    run: () => {
      const next = updateSettings({
        notifications: { dnd: !getSettings().notifications.dnd }
      })
      broadcast('settings:changed', next)
      if (!next.notifications.dnd) {
        notifications.notify({ title: 'Do Not Disturb off', source: 'system', kind: 'info' })
      }
    }
  })
  registerCommand({
    id: 'notify.test',
    title: 'Test Notification',
    keywords: 'notification toast test demo',
    run: () =>
      void notifications.notify({
        kind: 'info',
        title: 'JARVIS notification test',
        body: 'Toasts are wired up and elegant.',
        source: 'system'
      })
  })
  registerCommand({
    id: 'crypto.aiSummary',
    title: 'AI Market Summary',
    subtitle: 'Ask the AI to read the crypto tape',
    keywords: 'crypto market summary bitcoin analysis tape',
    run: async () => {
      const summary = await crypto.engine.summary()
      const funding = await crypto.fetchFunding(crypto.getCryptoConfig().watchlist)
      const lines = Object.values(summary.tickers).map(
        (t) => `${t.symbol}: ${t.price} (${t.changePct >= 0 ? '+' : ''}${t.changePct.toFixed(2)}% 24h)`
      )
      const fundingLines = funding.map((f) => `${f.symbol} funding ${(f.rate * 100).toFixed(4)}%`)
      const fng = summary.fearGreed ? `Fear & Greed: ${summary.fearGreed.value} (${summary.fearGreed.label})` : ''
      chatWindowService.show()
      const ack = await ai.send({
        conversationId: null,
        text: [
          'Give me a tight crypto market summary from this live data. Note anything unusual (funding extremes, fear/greed extremes, outsized moves):',
          ...lines,
          ...fundingLines,
          fng
        ]
          .filter(Boolean)
          .join('\n')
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

  void app.whenReady().then(async () => {
    initLogging()
    const bootLog = createLogger('boot')

    app.setAppUserModelId('dev.harry.jarvis-desktop')

    registerIpc()
    registerBuiltInCommands()
    registerWidgetCommands()
    registerWorkspaceCommands()
    registerAiCommands()
    // plugins load after built-in commands exist so they can extend the palette
    await loadPlugins()
    bridge.start()
    bridge.onEvent('media:changed', (payload) => {
      broadcast('media:changed', (payload as MediaInfo | null) ?? null)
    })
    windowService.onStateChange((state) => crypto.engine.setUiVisible(state.visible))
    crypto.engine.initFundingLoop()
    // keep the OS login item in sync with the setting (packaged builds only —
    // in dev the exe is the shared Electron binary, not something to register)
    const syncLoginItem = (): void => {
      if (app.isPackaged) {
        app.setLoginItemSettings({ openAtLogin: getSettings().general.launchAtLogin })
      }
    }
    syncLoginItem()
    onSettingsChanged(syncLoginItem)
    initAppIndex()
    windowService.init()
    windowService.createOverlay()
    paletteService.init()
    chatWindowService.init()
    toastWindowService.init()
    initDownloadsWatcher()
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
    // surface right after boot; `--add-widget=a,b,c` seeds widgets — all
    // used by automated verification.
    if (process.argv.includes('--open-chat')) chatWindowService.show()
    if (process.argv.includes('--open-palette')) paletteService.show()
    const addWidgetArg = process.argv.find((a) => a.startsWith('--add-widget='))
    if (addWidgetArg) {
      for (const type of addWidgetArg.slice('--add-widget='.length).split(',')) {
        addWidgetByType(type.trim())
      }
    }
    if (process.argv.includes('--test-notification')) {
      setTimeout(() => {
        notifications.notify({
          kind: 'info',
          title: 'JARVIS notification test',
          body: 'Toasts are wired up and elegant.',
          source: 'system'
        })
      }, 3000)
    }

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
    toastWindowService.destroy()
    settingsWindowService.destroy()
    disposeDownloadsWatcher()
    void disposePlugins() // best-effort; deactivations must not block quit
    bridge.stop()
    crypto.engine.shutdown()
    closeDb()
  })
}
