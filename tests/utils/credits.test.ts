import { describe, expect, it } from 'vitest'
import { estimateCreditsStart, lastDialogueEnd } from '../../src/utils/credits'

const lines = (...tail: string[]) => [...Array.from({ length: 20 }, () => 'Hi'), ...tail]
  .map((text, i) => ({ start: i * 10, end: i * 10 + 5, text }))

describe('credits', () => {
  it('ignores songs, music notes and signatures after the last line', () => {
    expect(lastDialogueEnd(lines('♪ la', '[Theme music]', 'www.site.com', 'Перевод: Иван'))).toBe(195)
  })
  it('counts sounds of a scene and ordinary words', () => {
    expect(lastDialogueEnd(lines('[door slams]'))).toBe(205)
    expect(lastDialogueEnd(lines('Перевод не дошёл'))).toBe(205)
  })
  it('does not trust a file with only a few lines', () => {
    expect(lastDialogueEnd(lines().slice(0, 5))).toBeNull()
  })
  it('takes the latest file and rejects implausible credits', () => {
    expect(estimateCreditsStart([2300, 2400], 2520)).toBe(2400)
    expect(estimateCreditsStart([2400, 9000], 2520)).toBe(2400)
    expect(estimateCreditsStart([2510], 2520)).toBeNull()
    expect(estimateCreditsStart([1000], 2520)).toBeNull()
    expect(estimateCreditsStart([], 2520)).toBeNull()
  })
})
