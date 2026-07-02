import { randomUUID } from 'node:crypto'
import { clipboard, desktopCapturer } from 'electron'
import { streamText, type LanguageModel, type ModelMessage } from 'ai'
import { createAnthropic } from '@ai-sdk/anthropic'
import { createOpenAI } from '@ai-sdk/openai'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import {
  AI_PROVIDERS,
  AI_PROVIDER_META,
  type AiConfigView,
  type AiProvider,
  type AiSendAck,
  type AiSendRequest
} from '@shared/ai'
import { getSettings, updateSettings } from '@main/core/settingsStore'
import { getSecret, setSecret, deleteSecret, hasSecret } from '@main/core/keyVault'
import { broadcast } from '@main/core/ipc'
import { createLogger } from '@main/core/logger'
import { windowService } from './windowService'
import { addMessage, createConversation, getMessages } from './chatStore'

/**
 * AiService — one streaming abstraction over six providers via the Vercel
 * AI SDK. Local providers (Ollama, LM Studio) ride the OpenAI-compatible
 * adapter against their /v1 endpoints. Streams are broadcast to renderers
 * as ai:delta / ai:done events keyed by requestId, and persisted to the
 * conversation store when they finish.
 */

const log = createLogger('ai')

const SYSTEM_PROMPT = [
  'You are JARVIS, a concise desktop copilot living in a heads-up overlay on the user\'s Windows machine.',
  'Answer directly and briefly; prefer tight prose or compact lists. Use markdown, and fenced code blocks with language tags for code.',
  'When given a screenshot or clipboard content, ground your answer in it.'
].join(' ')

const HISTORY_LIMIT = 30

const activeStreams = new Map<string, AbortController>()

/* ---- config ------------------------------------------------------------ */

export function getConfigView(): AiConfigView {
  const ai = getSettings().ai
  return {
    active: ai.active,
    providers: Object.fromEntries(
      AI_PROVIDERS.map((p) => [
        p,
        {
          hasKey: hasSecret(`ai:${p}`),
          model: ai.providers[p].model,
          ...(ai.providers[p].baseUrl ? { baseUrl: ai.providers[p].baseUrl } : {})
        }
      ])
    ) as AiConfigView['providers']
  }
}

export function setKey(provider: AiProvider, key: string): AiConfigView {
  setSecret(`ai:${provider}`, key.trim())
  return getConfigView()
}

export function clearKey(provider: AiProvider): AiConfigView {
  deleteSecret(`ai:${provider}`)
  return getConfigView()
}

export function setActive(provider: AiProvider, model: string): AiConfigView {
  const next = updateSettings({
    ai: {
      active: { provider, model },
      providers: { [provider]: { model } }
    }
  })
  broadcast('settings:changed', next)
  return getConfigView()
}

export function setBaseUrl(provider: AiProvider, baseUrl: string): AiConfigView {
  const next = updateSettings({ ai: { providers: { [provider]: { baseUrl } } } })
  broadcast('settings:changed', next)
  return getConfigView()
}

/* ---- model construction ------------------------------------------------ */

function buildModel(): LanguageModel {
  const ai = getSettings().ai
  const { provider, model } = ai.active
  const meta = AI_PROVIDER_META[provider]
  const key = getSecret(`ai:${provider}`)
  if (meta.needsKey && !key) {
    throw new Error(`No API key configured for ${meta.name}. Add one in the chat panel.`)
  }
  switch (provider) {
    case 'anthropic':
      return createAnthropic({ apiKey: key! })(model)
    case 'openai':
      return createOpenAI({ apiKey: key! })(model)
    case 'google':
      return createGoogleGenerativeAI({ apiKey: key! })(model)
    case 'openrouter':
      return createOpenRouter({ apiKey: key! }).chat(model)
    case 'ollama':
    case 'lmstudio': {
      const baseURL = ai.providers[provider].baseUrl ?? meta.defaultBaseUrl!
      return createOpenAICompatible({ name: provider, baseURL })(model)
    }
  }
}

/* ---- attachments ------------------------------------------------------- */

interface Attachment {
  kind: 'clipboard-text' | 'clipboard-image' | 'screen'
  text?: string
  image?: Buffer
}

async function resolveAttachment(attach: AiSendRequest['attach']): Promise<Attachment | null> {
  if (attach === 'clipboard') {
    const image = clipboard.readImage()
    if (!image.isEmpty()) {
      return { kind: 'clipboard-image', image: image.toPNG() }
    }
    const text = clipboard.readText().trim()
    if (text) return { kind: 'clipboard-text', text }
    throw new Error('Clipboard is empty.')
  }
  if (attach === 'screen') {
    const display = windowService.getTargetDisplay()
    // Cap at ~1568px wide — plenty for vision models, keeps payloads small.
    const scale = Math.min(1, 1568 / display.size.width)
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.round(display.size.width * scale),
        height: Math.round(display.size.height * scale)
      }
    })
    const source =
      sources.find((s) => s.display_id === String(display.id)) ?? sources[0]
    if (!source) throw new Error('Could not capture the screen.')
    return { kind: 'screen', image: source.thumbnail.toPNG() }
  }
  return null
}

/* ---- send / cancel ----------------------------------------------------- */

export async function send(request: AiSendRequest): Promise<AiSendAck> {
  const attachment = await resolveAttachment(request.attach)

  const conversation = request.conversationId
    ? { id: request.conversationId }
    : createConversation(request.text)
  const conversationId = conversation.id

  const userMessage = addMessage(conversationId, 'user', request.text, attachment?.kind)

  // Build model history: prior messages as plain text, the new user turn
  // with any attachment inlined as an extra part.
  const history = getMessages(conversationId)
  const prior = history.filter((m) => m.id !== userMessage.id).slice(-HISTORY_LIMIT)
  const messages: ModelMessage[] = prior.map((m) => ({
    role: m.role,
    content: m.content
  }))

  if (attachment?.image) {
    messages.push({
      role: 'user',
      content: [
        { type: 'text', text: request.text },
        { type: 'image', image: attachment.image }
      ]
    })
  } else if (attachment?.text) {
    messages.push({
      role: 'user',
      content: `${request.text}\n\n--- clipboard contents ---\n${attachment.text.slice(0, 20_000)}`
    })
  } else {
    messages.push({ role: 'user', content: request.text })
  }

  const model = buildModel()
  const requestId = randomUUID()
  const abort = new AbortController()
  activeStreams.set(requestId, abort)

  const { provider, model: modelId } = getSettings().ai.active
  log.info(`stream ${requestId} → ${provider}/${modelId} (conv ${conversationId})`)

  void (async () => {
    let assistantText = ''
    try {
      const result = streamText({
        model,
        system: SYSTEM_PROMPT,
        messages,
        abortSignal: abort.signal
      })
      for await (const delta of result.textStream) {
        assistantText += delta
        broadcast('ai:delta', { requestId, conversationId, text: delta })
      }
      addMessage(conversationId, 'assistant', assistantText)
      broadcast('ai:done', { requestId, conversationId })
      log.info(`stream ${requestId} done (${assistantText.length} chars)`)
    } catch (err) {
      const cancelled = abort.signal.aborted
      if (assistantText) {
        addMessage(conversationId, 'assistant', assistantText)
      }
      broadcast('ai:done', {
        requestId,
        conversationId,
        ...(cancelled ? { cancelled: true } : { error: humanizeError(err) })
      })
      if (!cancelled) log.error(`stream ${requestId} failed: ${String(err)}`)
    } finally {
      activeStreams.delete(requestId)
    }
  })()

  return { conversationId, requestId, userMessage }
}

export function cancel(requestId: string): void {
  activeStreams.get(requestId)?.abort()
}

function humanizeError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  if (/401|invalid[_ ]?api[_ ]?key|authentication/i.test(message)) {
    return 'Authentication failed — check your API key.'
  }
  if (/429|rate limit/i.test(message)) {
    return 'Rate limited by the provider — try again shortly.'
  }
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|network/i.test(message)) {
    return 'Could not reach the provider (network / local server offline?).'
  }
  return message
}
