// btc-round-number — a slightly more real JARVIS plugin example.
//
// Every 5 minutes, fetches BTC/USD from the CoinGecko public API via
// api.fetch, and notifies whenever the price has crossed a $1,000 boundary
// since the last time we checked (state persisted in api.storage so the
// comparison survives restarts). Cleans up its interval in deactivate().

const POLL_MS = 5 * 60 * 1000
const COINGECKO_URL = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd'
const STORAGE_KEY = 'lastPrice'

/** @param {import('@jarvis/plugin-sdk').JarvisPluginApi} api */
exports.activate = function activate(api) {
  let timer = null

  async function checkPrice() {
    let price
    try {
      const res = await api.fetch(COINGECKO_URL)
      if (!res.ok) {
        api.log.warn(`coingecko request failed: HTTP ${res.status}`)
        return
      }
      const data = await res.json()
      price = data && data.bitcoin && data.bitcoin.usd
      if (typeof price !== 'number' || !Number.isFinite(price)) {
        api.log.warn('coingecko response missing bitcoin.usd')
        return
      }
    } catch (err) {
      api.log.error(`coingecko fetch failed: ${String(err)}`)
      return
    }

    const lastPrice = api.storage.get(STORAGE_KEY)
    api.storage.set(STORAGE_KEY, price)

    if (typeof lastPrice !== 'number') {
      api.log.info(`baseline BTC price recorded: $${price.toFixed(2)}`)
      return
    }

    const lastBoundary = Math.floor(lastPrice / 1000)
    const currentBoundary = Math.floor(price / 1000)
    if (currentBoundary === lastBoundary) return

    const direction = price > lastPrice ? 'up' : 'down'
    api.notify({
      kind: direction === 'up' ? 'success' : 'warn',
      title: `BTC crossed $${(currentBoundary * 1000).toLocaleString()}`,
      body: `Now $${price.toFixed(2)}, was $${lastPrice.toFixed(2)}`
    })
    api.log.info(`BTC crossed a $1000 boundary (${direction}): $${lastPrice.toFixed(2)} -> $${price.toFixed(2)}`)
  }

  // Run once at startup, then on the polling interval.
  void checkPrice()
  timer = setInterval(() => void checkPrice(), POLL_MS)

  api.log.info('btc-round-number activated')

  exports.deactivate = function deactivate() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
    api.log.info('btc-round-number deactivated')
  }
}
