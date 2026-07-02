/**
 * Standalone data-source health check (node scripts/check-data-sources.mjs).
 * Validates every external endpoint the crypto/news/weather stack relies on,
 * including WS connectivity — useful for diagnosing geo-blocks and outages.
 */

const timeout = (ms) => AbortSignal.timeout(ms)

async function checkRest(name, url, validate) {
  try {
    const res = await fetch(url, { signal: timeout(8000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = await res.json()
    validate(body)
    console.log(`OK   ${name}`)
    return true
  } catch (err) {
    console.log(`FAIL ${name}: ${err.message}`)
    return false
  }
}

function checkWs(name, url, subscribe, expect) {
  return new Promise((resolve) => {
    const ws = new WebSocket(url)
    const timer = setTimeout(() => {
      ws.close()
      console.log(`FAIL ${name}: timeout`)
      resolve(false)
    }, 10_000)
    ws.onopen = () => {
      if (subscribe) ws.send(JSON.stringify(subscribe))
    }
    ws.onmessage = (event) => {
      if (expect(String(event.data))) {
        clearTimeout(timer)
        ws.close()
        console.log(`OK   ${name}`)
        resolve(true)
      }
    }
    ws.onerror = () => {
      clearTimeout(timer)
      console.log(`FAIL ${name}: socket error`)
      resolve(false)
    }
  })
}

await checkRest(
  'binance klines (data-api.binance.vision)',
  'https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=2',
  (b) => {
    if (!Array.isArray(b) || b.length === 0) throw new Error('unexpected shape')
  }
)
await checkRest(
  'bybit klines',
  'https://api.bybit.com/v5/market/kline?category=spot&symbol=BTCUSDT&interval=1&limit=2',
  (b) => {
    if (!b.result?.list?.length) throw new Error('unexpected shape')
  }
)
await checkRest(
  'bybit funding',
  'https://api.bybit.com/v5/market/tickers?category=linear&symbol=BTCUSDT',
  (b) => {
    if (b.result?.list?.[0]?.fundingRate === undefined) throw new Error('no fundingRate')
  }
)
await checkRest('alternative.me fear&greed', 'https://api.alternative.me/fng/?limit=1&format=json', (b) => {
  if (!b.data?.[0]?.value) throw new Error('no value')
})
await checkWs(
  'binance spot WS (data-stream.binance.vision)',
  'wss://data-stream.binance.vision/stream?streams=btcusdt@miniTicker',
  null,
  (d) => d.includes('24hrMiniTicker')
)
await checkWs(
  'bybit spot WS',
  'wss://stream.bybit.com/v5/public/spot',
  { op: 'subscribe', args: ['tickers.BTCUSDT'] },
  (d) => d.includes('lastPrice')
)
await checkWs(
  'bybit liquidation WS',
  'wss://stream.bybit.com/v5/public/linear',
  { op: 'subscribe', args: ['allLiquidation.BTCUSDT'] },
  (d) => d.includes('success') || d.includes('allLiquidation')
)

for (const feed of [
  'https://cointelegraph.com/rss',
  'https://decrypt.co/feed',
  'https://www.coindesk.com/arc/outboundfeeds/rss/'
]) {
  try {
    const res = await fetch(feed, { signal: timeout(8000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const text = await res.text()
    if (!text.includes('<item')) throw new Error('no items')
    console.log(`OK   rss ${new URL(feed).hostname}`)
  } catch (err) {
    console.log(`FAIL rss ${new URL(feed).hostname}: ${err.message}`)
  }
}
console.log('done')
