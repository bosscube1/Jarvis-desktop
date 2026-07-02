import { useState } from 'react'
import { AI_PROVIDERS, AI_PROVIDER_META, type AiConfigView, type AiProvider } from '@shared/ai'
import { jarvis } from '@renderer/lib/jarvis'

/**
 * Provider configuration panel: pick provider + model, store/clear API keys
 * (DPAPI vault in main — the key never comes back), and edit base URLs for
 * local servers.
 */

interface ProviderPanelProps {
  config: AiConfigView
  onConfig: (next: AiConfigView) => void
}

export default function ProviderPanel({ config, onConfig }: ProviderPanelProps): React.JSX.Element {
  const provider = config.active.provider
  const meta = AI_PROVIDER_META[provider]
  const state = config.providers[provider]
  const [keyDraft, setKeyDraft] = useState('')
  const [baseUrlDraft, setBaseUrlDraft] = useState<string | null>(null)

  const selectProvider = (p: AiProvider): void => {
    setKeyDraft('')
    setBaseUrlDraft(null)
    void jarvis.invoke('ai:setActive', p, config.providers[p].model).then(onConfig)
  }

  const setModel = (model: string): void => {
    if (!model.trim()) return
    void jarvis.invoke('ai:setActive', provider, model.trim()).then(onConfig)
  }

  const saveKey = (): void => {
    if (!keyDraft.trim()) return
    void jarvis.invoke('ai:setKey', provider, keyDraft).then((next) => {
      setKeyDraft('')
      onConfig(next)
    })
  }

  return (
    <div className="flex flex-col gap-2.5 border-b border-[var(--j-glass-border)] px-4 py-3">
      <div className="flex flex-wrap gap-1.5">
        {AI_PROVIDERS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => selectProvider(p)}
            className="mono cursor-pointer rounded-md border px-2 py-1 text-[10px] tracking-[0.12em]"
            style={
              p === provider
                ? {
                    borderColor: 'var(--j-primary)',
                    color: 'var(--j-primary)',
                    background: 'rgb(255 255 255 / 0.05)'
                  }
                : { borderColor: 'var(--j-glass-border)', color: 'var(--j-text-dim)', background: 'transparent' }
            }
          >
            {AI_PROVIDER_META[p].name.toUpperCase()}
            {config.providers[p].hasKey && AI_PROVIDER_META[p].needsKey && (
              <span className="ml-1 text-[var(--j-good)]">●</span>
            )}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <span className="mono w-12 text-[9px] tracking-[0.25em] text-[var(--j-text-faint)]">MODEL</span>
        <input
          key={`${provider}-model`}
          defaultValue={state.model}
          list={`models-${provider}`}
          onBlur={(e) => setModel(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && setModel((e.target as HTMLInputElement).value)}
          spellCheck={false}
          className="mono flex-1 rounded-md border border-[var(--j-glass-border)] bg-transparent px-2 py-1 text-[11px] text-[var(--j-text)] outline-none focus:border-[var(--j-primary-dim)]"
        />
        <datalist id={`models-${provider}`}>
          {meta.suggestedModels.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </div>

      {meta.needsKey && (
        <div className="flex items-center gap-2">
          <span className="mono w-12 text-[9px] tracking-[0.25em] text-[var(--j-text-faint)]">KEY</span>
          {state.hasKey ? (
            <div className="flex flex-1 items-center justify-between">
              <span className="mono text-[10px] tracking-[0.15em] text-[var(--j-good)]">
                ● STORED (ENCRYPTED)
              </span>
              <button
                type="button"
                onClick={() => void jarvis.invoke('ai:clearKey', provider).then(onConfig)}
                className="mono cursor-pointer border-0 bg-transparent p-0 text-[10px] tracking-[0.15em] text-[var(--j-text-faint)] hover:text-[var(--j-danger)]"
              >
                CLEAR
              </button>
            </div>
          ) : (
            <>
              <input
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && saveKey()}
                type="password"
                placeholder={`Paste ${meta.name} API key…`}
                spellCheck={false}
                className="mono flex-1 rounded-md border border-[var(--j-glass-border)] bg-transparent px-2 py-1 text-[11px] text-[var(--j-text)] outline-none focus:border-[var(--j-primary-dim)]"
              />
              <button
                type="button"
                onClick={saveKey}
                disabled={!keyDraft.trim()}
                className="mono cursor-pointer rounded-md border border-[var(--j-primary-dim)] bg-transparent px-2 py-1 text-[10px] tracking-[0.15em] text-[var(--j-primary)] disabled:opacity-40"
              >
                SAVE
              </button>
            </>
          )}
        </div>
      )}

      {meta.configurableBaseUrl && (
        <div className="flex items-center gap-2">
          <span className="mono w-12 text-[9px] tracking-[0.25em] text-[var(--j-text-faint)]">URL</span>
          <input
            value={baseUrlDraft ?? state.baseUrl ?? meta.defaultBaseUrl ?? ''}
            onChange={(e) => setBaseUrlDraft(e.target.value)}
            onBlur={() => {
              if (baseUrlDraft !== null && baseUrlDraft.trim()) {
                void jarvis.invoke('ai:setBaseUrl', provider, baseUrlDraft.trim()).then(onConfig)
              }
            }}
            spellCheck={false}
            className="mono flex-1 rounded-md border border-[var(--j-glass-border)] bg-transparent px-2 py-1 text-[11px] text-[var(--j-text)] outline-none focus:border-[var(--j-primary-dim)]"
          />
        </div>
      )}
    </div>
  )
}
