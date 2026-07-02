/**
 * AI provider abstraction types shared between main (AiService) and renderer
 * (chat surface, settings).
 */

export const AI_PROVIDERS = [
  'anthropic',
  'openai',
  'google',
  'openrouter',
  'ollama',
  'lmstudio'
] as const

export type AiProvider = (typeof AI_PROVIDERS)[number]

export interface AiProviderMeta {
  name: string
  /** needs an API key (local providers don't) */
  needsKey: boolean
  /** configurable base URL (local providers) */
  configurableBaseUrl: boolean
  defaultBaseUrl?: string
  defaultModel: string
  /** suggested models shown in the picker; any string is allowed */
  suggestedModels: string[]
  /** provider supports image (vision) input for its suggested models */
  vision: boolean
}

export const AI_PROVIDER_META: Record<AiProvider, AiProviderMeta> = {
  anthropic: {
    name: 'Anthropic',
    needsKey: true,
    configurableBaseUrl: false,
    defaultModel: 'claude-sonnet-5',
    suggestedModels: ['claude-sonnet-5', 'claude-opus-4-8', 'claude-haiku-4-5', 'claude-fable-5'],
    vision: true
  },
  openai: {
    name: 'OpenAI',
    needsKey: true,
    configurableBaseUrl: false,
    defaultModel: 'gpt-5.2',
    suggestedModels: ['gpt-5.2', 'gpt-5.2-mini', 'gpt-5.1', 'o4-mini'],
    vision: true
  },
  google: {
    name: 'Google',
    needsKey: true,
    configurableBaseUrl: false,
    defaultModel: 'gemini-3.5-flash',
    suggestedModels: ['gemini-3.5-flash', 'gemini-3.1-pro', 'gemini-flash-latest'],
    vision: true
  },
  openrouter: {
    name: 'OpenRouter',
    needsKey: true,
    configurableBaseUrl: false,
    defaultModel: 'deepseek/deepseek-r1:free',
    suggestedModels: [
      'deepseek/deepseek-r1:free',
      'anthropic/claude-sonnet-5',
      'openai/gpt-5.2',
      'meta-llama/llama-4-maverick:free'
    ],
    vision: false
  },
  ollama: {
    name: 'Ollama',
    needsKey: false,
    configurableBaseUrl: true,
    defaultBaseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
    suggestedModels: ['llama3.2', 'qwen3', 'gemma3', 'llava'],
    vision: false
  },
  lmstudio: {
    name: 'LM Studio',
    needsKey: false,
    configurableBaseUrl: true,
    defaultBaseUrl: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
    suggestedModels: ['local-model'],
    vision: false
  }
}

/** Sanitised provider status sent to the renderer (never includes keys). */
export interface AiConfigView {
  active: { provider: AiProvider; model: string }
  providers: Record<
    AiProvider,
    {
      hasKey: boolean
      baseUrl?: string
      model: string
    }
  >
}

export type ChatRole = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  conversationId: string
  role: ChatRole
  content: string
  /** what was attached to this message, for display */
  attachment?: 'clipboard-text' | 'clipboard-image' | 'screen'
  createdAt: number
}

export interface Conversation {
  id: string
  title: string
  createdAt: number
  updatedAt: number
}

export interface AiSendRequest {
  /** null → start a new conversation */
  conversationId: string | null
  text: string
  attach?: 'clipboard' | 'screen'
}

export interface AiSendAck {
  conversationId: string
  requestId: string
  /** the stored user message (with attachment note) for immediate display */
  userMessage: ChatMessage
}

export interface AiDelta {
  requestId: string
  conversationId: string
  text: string
}

export interface AiDone {
  requestId: string
  conversationId: string
  /** set when the stream failed or was cancelled */
  error?: string
  cancelled?: boolean
}
