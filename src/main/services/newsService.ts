import Parser from 'rss-parser'
import { DEFAULT_NEWS_FEEDS, type NewsItem } from '@shared/crypto'
import { kvGet, kvSet } from '@main/core/db'
import { createLogger } from '@main/core/logger'

/**
 * RSS news aggregation (crypto by default; feed list user-configurable —
 * feed URLs rot, so they live in the kv store). Fetched in main (renderer
 * CSP blocks remote connections), merged and sorted, cached 10 minutes.
 */

const log = createLogger('news')
const CACHE_MS = 10 * 60_000
const FEEDS_KEY = 'news-feeds'

const parser = new Parser({ timeout: 10_000 })

let cache: { items: NewsItem[]; fetchedAt: number } | null = null

export function getFeeds(): string[] {
  const stored = kvGet<string[]>(FEEDS_KEY)
  return Array.isArray(stored) && stored.length > 0 ? stored : [...DEFAULT_NEWS_FEEDS]
}

export function setFeeds(feeds: string[]): string[] {
  const clean = feeds.map((f) => f.trim()).filter((f) => /^https?:\/\//.test(f))
  kvSet(FEEDS_KEY, clean)
  cache = null
  return clean
}

export async function getNews(limit = 30): Promise<NewsItem[]> {
  if (cache && Date.now() - cache.fetchedAt < CACHE_MS) return cache.items.slice(0, limit)

  const feeds = getFeeds()
  const results = await Promise.allSettled(
    feeds.map(async (url) => {
      const feed = await parser.parseURL(url)
      const source = (feed.title ?? new URL(url).hostname).trim()
      return (feed.items ?? [])
        .filter((item) => item.title && item.link)
        .map<NewsItem>((item) => ({
          title: item.title!.trim(),
          link: item.link!,
          source,
          publishedAt: item.isoDate ? Date.parse(item.isoDate) : Date.now()
        }))
    })
  )

  const items: NewsItem[] = []
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      items.push(...result.value)
    } else {
      log.warn(`feed failed ${feeds[i]}: ${String(result.reason)}`)
    }
  })

  items.sort((a, b) => b.publishedAt - a.publishedAt)
  cache = { items, fetchedAt: Date.now() }
  log.info(`aggregated ${items.length} items from ${feeds.length} feeds`)
  return items.slice(0, limit)
}
