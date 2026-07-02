import { useEffect, useState } from 'react'
import type { CryptoConfig, PriceAlert } from '@shared/crypto'
import { jarvis } from '@renderer/lib/jarvis'
import { useCryptoEngine, useTickers, formatPrice, changeColor } from './useCrypto'
import type { WidgetProps } from './types'

/**
 * Watchlist widget: live prices + 24h change for the configured symbols.
 * Interactive mode: add/remove symbols, and set price alerts per row
 * (▲ above / ▼ below the current price via an inline input).
 */

export default function CryptoWidget({ interactive }: WidgetProps): React.JSX.Element {
  useCryptoEngine()
  const tickers = useTickers()
  const [config, setConfig] = useState<CryptoConfig | null>(null)
  const [alerts, setAlerts] = useState<PriceAlert[]>([])
  const [draft, setDraft] = useState('')
  const [alertFor, setAlertFor] = useState<string | null>(null)
  const [alertPrice, setAlertPrice] = useState('')

  useEffect(() => {
    void jarvis.invoke('crypto:getConfig').then(setConfig)
    void jarvis.invoke('crypto:alerts:list').then(setAlerts)
    return jarvis.on('crypto:alert', () => {
      void jarvis.invoke('crypto:alerts:list').then(setAlerts)
    })
  }, [])

  const saveConfig = (next: CryptoConfig): void => {
    setConfig(next)
    void jarvis.invoke('crypto:setConfig', next).then(setConfig)
  }

  const addSymbol = (): void => {
    const symbol = draft.toUpperCase().trim()
    if (!symbol || !config) return
    const full = symbol.endsWith('USDT') ? symbol : `${symbol}USDT`
    saveConfig({ watchlist: [...config.watchlist, full] })
    setDraft('')
  }

  const submitAlert = (symbol: string): void => {
    const price = Number(alertPrice)
    const current = tickers[symbol]?.price
    if (!Number.isFinite(price) || price <= 0 || !current) return
    const direction = price >= current ? 'above' : 'below'
    void jarvis.invoke('crypto:alerts:add', symbol, direction, price).then(setAlerts)
    setAlertFor(null)
    setAlertPrice('')
  }

  if (!config) return <div />

  return (
    <div className="flex h-full flex-col p-3 pt-6">
      <div className="flex-1 overflow-y-auto">
        {config.watchlist.map((symbol) => {
          const ticker = tickers[symbol]
          const symbolAlerts = alerts.filter((a) => a.symbol === symbol)
          return (
            <div key={symbol} className="group">
              <div className="flex items-center gap-2 px-1 py-1">
                <span className="mono w-14 text-[11px] tracking-[0.1em] text-[var(--j-text)]">
                  {symbol.replace('USDT', '')}
                </span>
                <span className="mono flex-1 text-right text-[12px] text-[var(--j-text)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {ticker ? formatPrice(ticker.price) : '—'}
                </span>
                <span
                  className="mono w-14 text-right text-[10px]"
                  style={{ color: ticker ? changeColor(ticker.changePct) : 'var(--j-text-faint)' }}
                >
                  {ticker ? `${ticker.changePct >= 0 ? '+' : ''}${ticker.changePct.toFixed(2)}%` : ''}
                </span>
                {interactive && (
                  <span className="hidden gap-1.5 group-hover:flex">
                    <button
                      type="button"
                      title="Set price alert"
                      onClick={() => {
                        setAlertFor(alertFor === symbol ? null : symbol)
                        setAlertPrice('')
                      }}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[10px] text-[var(--j-text-faint)] hover:text-[var(--j-warn)]"
                    >
                      ⚑
                    </button>
                    <button
                      type="button"
                      title="Remove"
                      onClick={() => saveConfig({ watchlist: config.watchlist.filter((s) => s !== symbol) })}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[10px] text-[var(--j-text-faint)] hover:text-[var(--j-danger)]"
                    >
                      ✕
                    </button>
                  </span>
                )}
              </div>
              {symbolAlerts.map((alert) => (
                <div key={alert.id} className="mono flex items-center gap-1 px-1 pb-0.5 text-[9px] text-[var(--j-warn)]">
                  <span>⚑ {alert.direction === 'above' ? '▲' : '▼'} {formatPrice(alert.price)}</span>
                  {interactive && (
                    <button
                      type="button"
                      onClick={() => void jarvis.invoke('crypto:alerts:remove', alert.id).then(setAlerts)}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[var(--j-text-faint)] hover:text-[var(--j-danger)]"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
              {alertFor === symbol && (
                <div className="flex items-center gap-1 px-1 pb-1">
                  <input
                    autoFocus
                    value={alertPrice}
                    onChange={(e) => setAlertPrice(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitAlert(symbol)
                      if (e.key === 'Escape') setAlertFor(null)
                    }}
                    placeholder={`Alert price (now ${tickers[symbol] ? formatPrice(tickers[symbol].price) : '?'})`}
                    className="mono w-full rounded border border-[var(--j-glass-border)] bg-transparent px-1.5 py-0.5 text-[10px] text-[var(--j-text)] outline-none"
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>

      {interactive && (
        <div className="mt-1 border-t border-[var(--j-glass-border)] pt-1.5">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addSymbol()}
            placeholder="Add symbol (e.g. DOGE)…"
            spellCheck={false}
            className="mono w-full border-0 bg-transparent text-[10px] tracking-[0.1em] text-[var(--j-text)] outline-none placeholder:text-[var(--j-text-faint)]"
          />
        </div>
      )}
    </div>
  )
}
