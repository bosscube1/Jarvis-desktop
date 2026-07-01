import { getDb } from '@main/core/db'

/**
 * Frecency — frequency × recency ranking for palette items.
 *
 * score = uses × 0.5^(ageDays / 14)  (two-week half-life)
 *
 * Item ids are the PaletteResult ids ("app:<aumid>", "cmd:<name>", …) so the
 * table is shared by every palette provider.
 */

let ready = false

function ensureTable(): void {
  if (ready) return
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS frecency (
      item_id   TEXT PRIMARY KEY,
      uses      INTEGER NOT NULL DEFAULT 0,
      last_used INTEGER NOT NULL DEFAULT 0
    ) STRICT;
  `)
  ready = true
}

export function recordUse(itemId: string): void {
  ensureTable()
  getDb()
    .prepare(
      `INSERT INTO frecency (item_id, uses, last_used) VALUES (?, 1, ?)
       ON CONFLICT(item_id) DO UPDATE SET uses = uses + 1, last_used = excluded.last_used`
    )
    .run(itemId, Date.now())
}

const HALF_LIFE_MS = 14 * 24 * 3600 * 1000

/** Map of itemId → frecency score for every known item. */
export function frecencyScores(): Map<string, number> {
  ensureTable()
  const rows = getDb().prepare('SELECT item_id, uses, last_used FROM frecency').all() as Array<{
    item_id: string
    uses: number
    last_used: number
  }>
  const now = Date.now()
  const scores = new Map<string, number>()
  for (const row of rows) {
    const age = Math.max(0, now - row.last_used)
    scores.set(row.item_id, row.uses * Math.pow(0.5, age / HALF_LIFE_MS))
  }
  return scores
}
