import { describe, expect, it } from 'vitest'
import { fuzzyMatch } from '@shared/fuzzy'

describe('fuzzyMatch', () => {
  it('returns null when the query is not a subsequence', () => {
    expect(fuzzyMatch('xyz', 'Visual Studio Code')).toBeNull()
    expect(fuzzyMatch('codee', 'code')).toBeNull()
  })

  it('matches the empty query with zero score', () => {
    expect(fuzzyMatch('', 'anything')).toEqual({ score: 0, ranges: [] })
  })

  it('ranks prefix matches above scattered matches', () => {
    const prefix = fuzzyMatch('code', 'Code')!
    const scattered = fuzzyMatch('code', 'Camera on device')!
    expect(prefix.score).toBeGreaterThan(scattered.score)
  })

  it('rewards word-boundary matches (initials)', () => {
    const initials = fuzzyMatch('vsc', 'Visual Studio Code')!
    const buried = fuzzyMatch('vsc', 'avascript compiler')
    expect(initials).not.toBeNull()
    if (buried) expect(initials.score).toBeGreaterThan(buried.score)
  })

  it('is case-insensitive', () => {
    expect(fuzzyMatch('SPOT', 'Spotify')).not.toBeNull()
  })

  it('produces correct highlight ranges for contiguous matches', () => {
    const result = fuzzyMatch('spot', 'Spotify')!
    expect(result.ranges).toEqual([[0, 4]])
  })

  it('produces split ranges for non-contiguous matches', () => {
    const result = fuzzyMatch('vc', 'Visual Code')!
    expect(result.ranges).toEqual([
      [0, 1],
      [7, 8]
    ])
  })

  it('prefers shorter targets on otherwise similar matches', () => {
    const short = fuzzyMatch('note', 'Notepad')!
    const long = fuzzyMatch('note', 'Notepad++ (Administrator Edition)')!
    expect(short.score).toBeGreaterThan(long.score)
  })
})
