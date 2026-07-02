import type { Settings } from './settings'
import type { DeepPartial } from './merge'
import type { GeocodeResult, MediaAction, MediaInfo, WeatherData, WidgetInstance } from './widgets'
import type {
  AiConfigView,
  AiDelta,
  AiDone,
  AiProvider,
  AiSendAck,
  AiSendRequest,
  ChatMessage,
  Conversation
} from './ai'
import type { NotificationItem } from './notifications'
import type {
  Candle,
  CryptoConfig,
  CryptoSummary,
  FundingInfo,
  KlineInterval,
  KlineUpdate,
  LiquidationSummary,
  NewsItem,
  PriceAlert,
  TickerMap
} from './crypto'

/**
 * Typed IPC contract between main and renderer.
 *
 * - RpcContracts:   request/response over `ipcRenderer.invoke`
 * - EventContracts: main → renderer broadcasts over `webContents.send`
 *
 * The preload script only bridges channels listed here, so the contract is
 * also the security allowlist.
 */

export interface AppInfo {
  version: string
  electron: string
  chrome: string
  /** process.platform of the main process ('win32' everywhere we ship) */
  platform: string
}

export interface SystemStats {
  /** total CPU utilisation 0..100 */
  cpuPct: number
  memUsedPct: number
  memUsedGb: number
  memTotalGb: number
  uptimeSec: number
  /** NVIDIA GPU stats via nvidia-smi; absent when unavailable */
  gpuPct?: number
  gpuMemUsedMb?: number
  gpuMemTotalMb?: number
}

export interface OverlayState {
  visible: boolean
  interactive: boolean
  /**
   * true when interactive mode was pinned by the user (hotkey/tray) rather
   * than requested transiently by pointer hover — pinned mode ignores
   * hover-out requests.
   */
  pinned: boolean
}

export interface RendererLogEntry {
  level: 'debug' | 'info' | 'warn' | 'error'
  scope: string
  message: string
}

/** One row in the command palette result list. */
export interface PaletteResult {
  /** stable id, also the frecency key (e.g. "app:<aumid>", "cmd:<name>") */
  id: string
  kind: 'command' | 'app' | 'theme'
  title: string
  subtitle?: string
  /** matched character ranges in `title` for highlighting */
  ranges: Array<[number, number]>
}

export interface RpcContracts {
  'app:info': { args: []; result: AppInfo }
  'settings:get': { args: []; result: Settings }
  'settings:update': { args: [DeepPartial<Settings>]; result: Settings }
  'overlay:getState': { args: []; result: OverlayState }
  /** hover-driven interactivity request; ignored while pinned */
  'overlay:setInteractive': { args: [boolean]; result: OverlayState }
  /** user-driven pin/unpin of interactive mode (hotkey, tray) */
  'overlay:togglePinned': { args: []; result: OverlayState }
  'overlay:toggle': { args: []; result: OverlayState }
  'log:write': { args: [RendererLogEntry]; result: void }
  /** ranked palette results for a query ('' = frecent items) */
  'palette:query': { args: [string]; result: PaletteResult[] }
  /** run a palette result by id; hides the palette on success */
  'palette:execute': { args: [string]; result: void }
  'palette:hide': { args: []; result: void }
  'widgets:list': { args: []; result: WidgetInstance[] }
  /** replace the whole layout (canvas saves after drag/resize/config edits) */
  'widgets:save': { args: [WidgetInstance[]]; result: void }
  'weather:geocode': { args: [string]; result: GeocodeResult[] }
  'weather:get': { args: [number, number]; result: WeatherData }
  'ai:getConfig': { args: []; result: AiConfigView }
  'ai:setKey': { args: [AiProvider, string]; result: AiConfigView }
  'ai:clearKey': { args: [AiProvider]; result: AiConfigView }
  'ai:setActive': { args: [AiProvider, string]; result: AiConfigView }
  'ai:setBaseUrl': { args: [AiProvider, string]; result: AiConfigView }
  'ai:send': { args: [AiSendRequest]; result: AiSendAck }
  'ai:cancel': { args: [string]; result: void }
  'chat:list': { args: []; result: Conversation[] }
  'chat:messages': { args: [string]; result: ChatMessage[] }
  'chat:delete': { args: [string]; result: Conversation[] }
  'chat:hide': { args: []; result: void }
  /** now-playing snapshot; null when nothing plays or the bridge is down */
  'media:get': { args: []; result: MediaInfo | null }
  'media:control': { args: [MediaAction]; result: void }
  /** start a voice interaction (same as the hotkey) */
  'voice:trigger': { args: []; result: void }
  'voice:stopSpeaking': { args: []; result: void }
  /** renderer reports TTS audio finished/failed so state returns to idle */
  'voice:playbackDone': { args: []; result: void }
  'crypto:getConfig': { args: []; result: CryptoConfig }
  'crypto:setConfig': { args: [CryptoConfig]; result: CryptoConfig }
  'crypto:klines': { args: [string, KlineInterval, number]; result: Candle[] }
  'crypto:summary': { args: []; result: CryptoSummary }
  'crypto:alerts:list': { args: []; result: PriceAlert[] }
  'crypto:alerts:add': { args: [string, 'above' | 'below', number]; result: PriceAlert[] }
  'crypto:alerts:remove': { args: [string]; result: PriceAlert[] }
  /** refcounted engine activation (widgets call on mount/unmount) */
  'crypto:subscribe': { args: []; result: void }
  'crypto:unsubscribe': { args: []; result: void }
  'crypto:kline:subscribe': { args: [string, KlineInterval]; result: void }
  'crypto:kline:unsubscribe': { args: [string, KlineInterval]; result: void }
  'news:get': { args: []; result: NewsItem[] }
  /** open an http(s) URL in the default browser */
  'shell:open': { args: [string]; result: void }
  'notify:list': { args: []; result: NotificationItem[] }
  'notify:markAllRead': { args: []; result: NotificationItem[] }
  'notify:clear': { args: []; result: NotificationItem[] }
  'notify:unreadCount': { args: []; result: number }
  /** open a notification's target (URL in browser / file in explorer) */
  'notify:open': { args: [string]; result: void }
  /** toast window reports no visible toasts → main hides the window */
  'toasts:empty': { args: []; result: void }
  /** hover-interactivity request from the toast window */
  'toasts:setInteractive': { args: [boolean]; result: void }
  'settings:show': { args: []; result: void }
  'settings:hide': { args: []; result: void }
}

export type VoiceStateKind = 'idle' | 'listening' | 'processing' | 'speaking'

export interface VoiceState {
  state: VoiceStateKind
  /** last transcript (processing/speaking) or error detail (idle) */
  detail?: string
}

export interface EventContracts {
  'settings:changed': Settings
  'overlay:state': OverlayState
  'system:stats': SystemStats
  /** fired every time the palette window is shown — reset query, focus input */
  'palette:opened': null
  /** layout mutated in the main process (palette "Add Widget" commands) */
  'widgets:changed': WidgetInstance[]
  /** chat window shown; payload optionally names a conversation to open */
  'chat:opened': { conversationId: string } | null
  'ai:delta': AiDelta
  'ai:done': AiDone
  'media:changed': MediaInfo | null
  'voice:state': VoiceState
  /** mp3 audio to play (base64), or null to stop playback */
  'voice:audio': { mp3Base64: string } | null
  'crypto:tickers': TickerMap
  'crypto:kline': KlineUpdate
  'crypto:liquidations': LiquidationSummary
  'crypto:funding': FundingInfo[]
  'crypto:alert': { alert: PriceAlert; price: number }
  /** show a toast (toast window) */
  'notify:toast': NotificationItem
  /** notification store changed; payload = unread count */
  'notify:changed': number
}

export const RPC_CHANNELS = [
  'app:info',
  'settings:get',
  'settings:update',
  'overlay:getState',
  'overlay:setInteractive',
  'overlay:togglePinned',
  'overlay:toggle',
  'log:write',
  'palette:query',
  'palette:execute',
  'palette:hide',
  'widgets:list',
  'widgets:save',
  'weather:geocode',
  'weather:get',
  'ai:getConfig',
  'ai:setKey',
  'ai:clearKey',
  'ai:setActive',
  'ai:setBaseUrl',
  'ai:send',
  'ai:cancel',
  'chat:list',
  'chat:messages',
  'chat:delete',
  'chat:hide',
  'media:get',
  'media:control',
  'voice:trigger',
  'voice:stopSpeaking',
  'voice:playbackDone',
  'crypto:getConfig',
  'crypto:setConfig',
  'crypto:klines',
  'crypto:summary',
  'crypto:alerts:list',
  'crypto:alerts:add',
  'crypto:alerts:remove',
  'crypto:subscribe',
  'crypto:unsubscribe',
  'crypto:kline:subscribe',
  'crypto:kline:unsubscribe',
  'news:get',
  'shell:open',
  'notify:list',
  'notify:markAllRead',
  'notify:clear',
  'notify:unreadCount',
  'notify:open',
  'toasts:empty',
  'toasts:setInteractive',
  'settings:show',
  'settings:hide'
] as const satisfies readonly (keyof RpcContracts)[]

export const EVENT_CHANNELS = [
  'settings:changed',
  'overlay:state',
  'system:stats',
  'palette:opened',
  'widgets:changed',
  'chat:opened',
  'ai:delta',
  'ai:done',
  'media:changed',
  'voice:state',
  'voice:audio',
  'crypto:tickers',
  'crypto:kline',
  'crypto:liquidations',
  'crypto:funding',
  'crypto:alert',
  'notify:toast',
  'notify:changed'
] as const satisfies readonly (keyof EventContracts)[]

/** Identifies which UI a renderer window hosts (passed as ?surface=). */
export type Surface = 'overlay' | 'palette' | 'settings' | 'chat' | 'toasts'

/** The API exposed on `window.jarvis` by the preload script. */
export interface JarvisApi {
  invoke<K extends keyof RpcContracts>(
    channel: K,
    ...args: RpcContracts[K]['args']
  ): Promise<RpcContracts[K]['result']>
  /** Subscribe to a broadcast; returns an unsubscribe function. */
  on<K extends keyof EventContracts>(
    channel: K,
    listener: (payload: EventContracts[K]) => void
  ): () => void
  /** Which surface this window hosts. */
  surface: Surface
}
