/**
 * Fuzzy matcher for the command palette.
 *
 * Greedy forward subsequence matching with quality bonuses:
 *  - match at the very start of the target
 *  - match on a word boundary (after space / - / _ / . / ( or a camelCase hump)
 *  - contiguous runs
 * and a small penalty per skipped character, normalised so short targets
 * aren't unfairly favoured. Case-insensitive. Returns null when the query is
 * not a subsequence of the target.
 */

export interface FuzzyResult {
  score: number
  /** matched character index ranges [start, endExclusive] for highlighting */
  ranges: Array<[number, number]>
}

const BONUS_START = 10
const BONUS_WORD_BOUNDARY = 7
const BONUS_CAMEL = 6
const BONUS_CONTIGUOUS = 5
const BONUS_BASE = 1
const GAP_PENALTY = 0.3

function isBoundaryChar(ch: string): boolean {
  return ch === ' ' || ch === '-' || ch === '_' || ch === '.' || ch === '(' || ch === '/'
}

export function fuzzyMatch(query: string, target: string): FuzzyResult | null {
  const q = query.trim().toLowerCase()
  const t = target.toLowerCase()
  if (q.length === 0) return { score: 0, ranges: [] }
  if (q.length > t.length) return null

  let score = 0
  let qi = 0
  let prevMatched = false
  let gap = 0
  const ranges: Array<[number, number]> = []

  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      let bonus = BONUS_BASE
      if (ti === 0) {
        bonus = BONUS_START
      } else if (isBoundaryChar(t[ti - 1])) {
        bonus = BONUS_WORD_BOUNDARY
      } else if (
        target[ti] >= 'A' &&
        target[ti] <= 'Z' &&
        target[ti - 1] >= 'a' &&
        target[ti - 1] <= 'z'
      ) {
        bonus = BONUS_CAMEL
      }
      if (prevMatched) bonus += BONUS_CONTIGUOUS
      score += bonus - Math.min(gap * GAP_PENALTY, 3)

      const last = ranges[ranges.length - 1]
      if (last && last[1] === ti) {
        last[1] = ti + 1
      } else {
        ranges.push([ti, ti + 1])
      }
      prevMatched = true
      gap = 0
      qi++
    } else {
      prevMatched = false
      gap++
    }
  }

  if (qi < q.length) return null

  // normalise: perfect-prefix short queries score comparably across targets,
  // and shorter targets get a mild edge on ties.
  const normalised = score / q.length + 2 / (1 + t.length / 24)
  return { score: normalised, ranges }
}
