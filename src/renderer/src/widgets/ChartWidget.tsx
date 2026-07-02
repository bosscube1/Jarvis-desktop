import { useEffect, useRef, useState } from 'react'
import {
  createChart,
  CandlestickSeries,
  ColorType,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type UTCTimestamp
} from 'lightweight-charts'
import { KLINE_INTERVALS, type Candle, type KlineInterval } from '@shared/crypto'
import { jarvis, createUiLogger } from '@renderer/lib/jarvis'
import { useCryptoEngine } from './useCrypto'
import type { WidgetProps } from './types'

/**
 * Live candlestick chart (TradingView lightweight-charts): seeds from REST
 * klines, then applies streaming kline updates. Symbol + interval are
 * per-widget config, editable in interactive mode.
 */

const log = createUiLogger('chart')

function toSeries(candle: Candle): CandlestickData {
  return {
    time: candle.time as UTCTimestamp,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close
  }
}

export default function ChartWidget({ instance, interactive, updateConfig }: WidgetProps): React.JSX.Element {
  useCryptoEngine()
  const symbol = typeof instance.config.symbol === 'string' ? instance.config.symbol : 'BTCUSDT'
  const interval = (
    KLINE_INTERVALS.includes(instance.config.interval as KlineInterval)
      ? instance.config.interval
      : '15m'
  ) as KlineInterval

  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const [error, setError] = useState(false)
  const [symbolDraft, setSymbolDraft] = useState<string | null>(null)

  // chart lifecycle
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const styles = getComputedStyle(document.documentElement)
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: styles.getPropertyValue('--j-text-faint').trim() || '#888',
        fontSize: 10,
        attributionLogo: false
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.04)' },
        horzLines: { color: 'rgba(255,255,255,0.04)' }
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { mode: 0 }
    })
    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#34E8A0',
      downColor: '#FF4B5C',
      borderUpColor: '#34E8A0',
      borderDownColor: '#FF4B5C',
      wickUpColor: 'rgba(52,232,160,0.6)',
      wickDownColor: 'rgba(255,75,92,0.6)'
    })
    chartRef.current = chart
    seriesRef.current = series
    return () => {
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
    }
  }, [])

  // data: seed + live subscription per symbol/interval
  useEffect(() => {
    let cancelled = false
    setError(false)
    jarvis
      .invoke('crypto:klines', symbol, interval, 300)
      .then((candles) => {
        if (!cancelled && seriesRef.current) {
          seriesRef.current.setData(candles.map(toSeries))
          chartRef.current?.timeScale().fitContent()
        }
      })
      .catch((err) => {
        setError(true)
        log.warn(`klines failed: ${String(err)}`)
      })

    void jarvis.invoke('crypto:kline:subscribe', symbol, interval)
    const unsubscribe = jarvis.on('crypto:kline', (update) => {
      if (update.symbol === symbol && update.interval === interval && seriesRef.current) {
        seriesRef.current.update(toSeries(update.candle))
      }
    })
    return () => {
      cancelled = true
      unsubscribe()
      void jarvis.invoke('crypto:kline:unsubscribe', symbol, interval)
    }
  }, [symbol, interval])

  return (
    <div className="flex h-full flex-col p-2 pt-6">
      <div className="flex items-center gap-2 px-1 pb-1">
        {symbolDraft !== null ? (
          <input
            autoFocus
            value={symbolDraft}
            onChange={(e) => setSymbolDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const s = symbolDraft.toUpperCase().trim()
                if (s) updateConfig({ symbol: s.endsWith('USDT') ? s : `${s}USDT` })
                setSymbolDraft(null)
              }
              if (e.key === 'Escape') setSymbolDraft(null)
            }}
            onBlur={() => setSymbolDraft(null)}
            className="mono w-24 rounded border border-[var(--j-glass-border)] bg-transparent px-1.5 py-0.5 text-[11px] text-[var(--j-text)] outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => interactive && setSymbolDraft(symbol.replace('USDT', ''))}
            className="mono cursor-pointer border-0 bg-transparent p-0 text-[12px] tracking-[0.15em] text-[var(--j-primary)]"
            style={{ textShadow: '0 0 8px var(--j-glow)' }}
            title={interactive ? 'Change symbol' : undefined}
          >
            {symbol.replace('USDT', '')}
            <span className="text-[var(--j-text-faint)]">/USDT</span>
          </button>
        )}
        <div className="ml-auto flex gap-1">
          {KLINE_INTERVALS.map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => interactive && updateConfig({ interval: i })}
              className="mono cursor-pointer rounded border-0 bg-transparent px-1 py-0.5 text-[9px] tracking-[0.1em]"
              style={{
                color: i === interval ? 'var(--j-primary)' : 'var(--j-text-faint)',
                background: i === interval ? 'rgb(255 255 255 / 0.06)' : 'transparent'
              }}
            >
              {i.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <div className="mono flex flex-1 items-center justify-center text-[10px] tracking-[0.25em] text-[var(--j-warn)]">
          MARKET DATA UNAVAILABLE
        </div>
      ) : (
        <div ref={containerRef} className="min-h-0 flex-1" />
      )}
    </div>
  )
}
