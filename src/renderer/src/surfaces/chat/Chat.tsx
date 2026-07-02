import { useCallback, useEffect, useRef, useState } from 'react'
import { AI_PROVIDER_META, type AiConfigView, type ChatMessage, type Conversation } from '@shared/ai'
import { jarvis, createUiLogger } from '@renderer/lib/jarvis'
import CornerBrackets from '@renderer/components/CornerBrackets'
import Markdown from './Markdown'
import ProviderPanel from './ProviderPanel'

/**
 * AI chat surface: streaming conversation view with history, provider
 * setup, and attachment actions (clipboard / screen). Esc hides the window.
 */

const log = createUiLogger('chat')

const ATTACH_LABEL: Record<NonNullable<ChatMessage['attachment']>, string> = {
  'clipboard-text': '📋 CLIPBOARD',
  'clipboard-image': '📋 CLIPBOARD IMAGE',
  screen: '🖥 SCREEN CAPTURE'
}

interface StreamState {
  requestId: string
  text: string
}

export default function Chat(): React.JSX.Element {
  const [config, setConfig] = useState<AiConfigView | null>(null)
  const [showSetup, setShowSetup] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [stream, setStream] = useState<StreamState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [attach, setAttach] = useState<'clipboard' | 'screen' | null>(null)

  const inputRef = useRef<HTMLTextAreaElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const conversationRef = useRef<string | null>(null)
  conversationRef.current = conversationId

  const refreshConfig = useCallback(() => {
    void jarvis.invoke('ai:getConfig').then(setConfig)
  }, [])

  const loadConversation = useCallback((id: string | null) => {
    setConversationId(id)
    setError(null)
    setStream(null)
    if (id) {
      void jarvis.invoke('chat:messages', id).then(setMessages)
    } else {
      setMessages([])
    }
  }, [])

  useEffect(() => {
    refreshConfig()
    void jarvis.invoke('chat:list').then(setConversations)

    const offOpened = jarvis.on('chat:opened', (payload) => {
      if (payload?.conversationId && payload.conversationId !== conversationRef.current) {
        loadConversation(payload.conversationId)
        void jarvis.invoke('chat:list').then(setConversations)
      }
      inputRef.current?.focus()
    })
    const offDelta = jarvis.on('ai:delta', (delta) => {
      if (delta.conversationId !== conversationRef.current) return
      setStream((s) =>
        s && s.requestId === delta.requestId
          ? { ...s, text: s.text + delta.text }
          : { requestId: delta.requestId, text: delta.text }
      )
    })
    const offDone = jarvis.on('ai:done', (done) => {
      if (done.conversationId !== conversationRef.current) return
      setStream(null)
      if (done.error) setError(done.error)
      void jarvis.invoke('chat:messages', done.conversationId).then(setMessages)
      void jarvis.invoke('chat:list').then(setConversations)
    })
    return () => {
      offOpened()
      offDelta()
      offDone()
    }
  }, [loadConversation, refreshConfig])

  // Esc hides the chat window
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') void jarvis.invoke('chat:hide')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // pin to bottom while streaming unless the user scrolled up
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const nearBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120
    if (nearBottom) bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, stream])

  const busy = stream !== null

  const send = useCallback(() => {
    const text = draft.trim()
    if (!text || busy) return
    setDraft('')
    setError(null)
    const attachNow = attach
    setAttach(null)
    jarvis
      .invoke('ai:send', {
        conversationId,
        text,
        ...(attachNow ? { attach: attachNow } : {})
      })
      .then((ack) => {
        setConversationId(ack.conversationId)
        setMessages((m) => [...m, ack.userMessage])
        setStream({ requestId: ack.requestId, text: '' })
        void jarvis.invoke('chat:list').then(setConversations)
      })
      .catch((err) => {
        setError(String(err?.message ?? err).replace(/^.*Error invoking remote method '[^']+': /, ''))
        log.warn(`send failed: ${String(err)}`)
      })
  }, [draft, busy, attach, conversationId])

  const providerLabel = config
    ? `${AI_PROVIDER_META[config.active.provider].name} · ${config.active.model}`
    : '…'

  return (
    <div className="glass glass-glow relative flex h-full flex-col overflow-hidden">
      <CornerBrackets size={16} thickness={2} inset={4} />

      {/* header */}
      <div className="flex items-center gap-2 border-b border-[var(--j-glass-border)] px-4 py-2.5">
        <span
          className="mono text-[11px] tracking-[0.3em] text-[var(--j-primary)]"
          style={{ textShadow: '0 0 10px var(--j-glow)' }}
        >
          JARVIS
        </span>
        <button
          type="button"
          onClick={() => {
            setShowSetup((v) => !v)
            setShowHistory(false)
          }}
          title="Provider settings"
          className="mono cursor-pointer truncate border-0 bg-transparent p-0 text-[9px] tracking-[0.15em] text-[var(--j-text-faint)] hover:text-[var(--j-text-dim)]"
        >
          {providerLabel.toUpperCase()} ▾
        </button>
        <div className="ml-auto flex items-center gap-3">
          <button
            type="button"
            onClick={() => loadConversation(null)}
            title="New conversation"
            className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-[var(--j-text-faint)] hover:text-[var(--j-primary)]"
          >
            ＋
          </button>
          <button
            type="button"
            onClick={() => {
              setShowHistory((v) => !v)
              setShowSetup(false)
            }}
            title="History"
            className="cursor-pointer border-0 bg-transparent p-0 text-[13px]"
            style={{ color: showHistory ? 'var(--j-primary)' : 'var(--j-text-faint)' }}
          >
            ≡
          </button>
          <button
            type="button"
            onClick={() => void jarvis.invoke('chat:hide')}
            title="Close (Esc)"
            className="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-[var(--j-text-faint)] hover:text-[var(--j-danger)]"
          >
            ✕
          </button>
        </div>
      </div>

      {showSetup && config && (
        <ProviderPanel
          config={config}
          onConfig={(next) => {
            setConfig(next)
          }}
        />
      )}

      {showHistory ? (
        <div className="flex-1 overflow-y-auto px-2 py-2">
          {conversations.length === 0 && (
            <div className="mono flex h-full items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
              NO CONVERSATIONS YET
            </div>
          )}
          {conversations.map((c) => (
            <div key={c.id} className="group flex items-center">
              <button
                type="button"
                onClick={() => {
                  loadConversation(c.id)
                  setShowHistory(false)
                }}
                className="flex-1 cursor-pointer truncate rounded-lg border-0 bg-transparent px-3 py-2 text-left text-[13px]"
                style={{ color: c.id === conversationId ? 'var(--j-primary)' : 'var(--j-text-dim)' }}
              >
                {c.title}
                <span className="mono ml-2 text-[9px] text-[var(--j-text-faint)]">
                  {new Date(c.updatedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void jarvis.invoke('chat:delete', c.id).then((rest) => {
                    setConversations(rest)
                    if (c.id === conversationRef.current) loadConversation(null)
                  })
                }
                className="cursor-pointer border-0 bg-transparent px-2 text-[11px] text-transparent group-hover:text-[var(--j-text-faint)] hover:!text-[var(--j-danger)]"
                title="Delete conversation"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div ref={scrollerRef} className="flex-1 overflow-y-auto px-4 py-3">
          {messages.length === 0 && !stream && (
            <div className="mono flex h-full flex-col items-center justify-center gap-2 text-[10px] tracking-[0.25em] text-[var(--j-text-faint)]">
              <span className="text-xl text-[var(--j-primary-dim)]">◐</span>
              <span>HOW CAN I HELP?</span>
            </div>
          )}
          <div className="flex flex-col gap-3">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="ml-8 self-end">
                  {m.attachment && (
                    <div className="mono mb-0.5 text-right text-[8px] tracking-[0.2em] text-[var(--j-text-faint)]">
                      {ATTACH_LABEL[m.attachment]}
                    </div>
                  )}
                  <div
                    className="select-text rounded-xl rounded-br-sm px-3 py-2 text-[13px] leading-relaxed text-[var(--j-text)]"
                    style={{ background: 'rgb(255 255 255 / 0.08)', border: '1px solid var(--j-glass-border)' }}
                  >
                    {m.content}
                  </div>
                </div>
              ) : (
                <div key={m.id} className="mr-4">
                  <Markdown>{m.content}</Markdown>
                </div>
              )
            )}
            {stream && (
              <div className="mr-4">
                <Markdown>{stream.text}</Markdown>
                <span
                  className="mt-1 inline-block h-3.5 w-2 animate-pulse"
                  style={{ background: 'var(--j-primary)', boxShadow: '0 0 8px var(--j-glow)' }}
                />
              </div>
            )}
            {error && (
              <div
                className="mono rounded-lg border px-3 py-2 text-[11px] leading-relaxed"
                style={{ borderColor: 'var(--j-danger)', color: 'var(--j-danger)', background: 'rgb(255 75 92 / 0.07)' }}
              >
                {error}
              </div>
            )}
          </div>
          <div ref={bottomRef} />
        </div>
      )}

      {/* composer */}
      <div className="border-t border-[var(--j-glass-border)] px-3 py-2.5">
        {attach && (
          <div className="mono mb-1.5 flex items-center gap-2 text-[9px] tracking-[0.2em] text-[var(--j-primary)]">
            <span>{attach === 'screen' ? '🖥 SCREEN WILL BE ATTACHED' : '📋 CLIPBOARD WILL BE ATTACHED'}</span>
            <button
              type="button"
              onClick={() => setAttach(null)}
              className="cursor-pointer border-0 bg-transparent p-0 text-[var(--j-text-faint)] hover:text-[var(--j-danger)]"
            >
              ✕
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <div className="flex gap-1.5 pb-1.5">
            <button
              type="button"
              onClick={() => setAttach((a) => (a === 'clipboard' ? null : 'clipboard'))}
              title="Attach clipboard"
              className="cursor-pointer border-0 bg-transparent p-0 text-[13px]"
              style={{ color: attach === 'clipboard' ? 'var(--j-primary)' : 'var(--j-text-faint)' }}
            >
              📋
            </button>
            <button
              type="button"
              onClick={() => setAttach((a) => (a === 'screen' ? null : 'screen'))}
              title="Attach screen capture"
              className="cursor-pointer border-0 bg-transparent p-0 text-[13px]"
              style={{ color: attach === 'screen' ? 'var(--j-primary)' : 'var(--j-text-faint)' }}
            >
              🖥
            </button>
          </div>
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            rows={Math.min(5, Math.max(1, draft.split('\n').length))}
            placeholder="Ask JARVIS…  (Enter to send, Shift+Enter for newline)"
            spellCheck={false}
            className="max-h-32 flex-1 resize-none rounded-lg border border-[var(--j-glass-border)] bg-transparent px-3 py-2 text-[13px] leading-relaxed text-[var(--j-text)] outline-none placeholder:text-[var(--j-text-faint)] focus:border-[var(--j-primary-dim)]"
          />
          {busy ? (
            <button
              type="button"
              onClick={() => stream && void jarvis.invoke('ai:cancel', stream.requestId)}
              title="Stop generating"
              className="mono cursor-pointer rounded-lg border border-[var(--j-danger)] bg-transparent px-3 py-2 text-[11px] text-[var(--j-danger)]"
            >
              ◼
            </button>
          ) : (
            <button
              type="button"
              onClick={send}
              disabled={!draft.trim()}
              title="Send"
              className="mono cursor-pointer rounded-lg border border-[var(--j-primary-dim)] bg-transparent px-3 py-2 text-[11px] text-[var(--j-primary)] disabled:opacity-40"
            >
              ➤
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
