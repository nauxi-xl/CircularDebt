import { expect, it } from 'vitest'
import { splitEqual, splitWeighted } from './split'

it('gives the remainder to the payer when included', () => {
  expect(splitEqual(100, ['a', 'b', 'c'], 'b')).toEqual([{ memberId: 'a', amount: 33 }, { memberId: 'b', amount: 34 }, { memberId: 'c', amount: 33 }])
})
it('gives the remainder to the first member otherwise', () => {
  const s = splitEqual(100, ['a', 'b', 'c'], 'x')
  expect(s.map((x) => x.amount)).toEqual([34, 33, 33])
  expect(s.reduce((t, x) => t + x.amount, 0)).toBe(100)
})
it('omits zero-amount shares when amount is smaller than member count', () => {
  expect(splitEqual(2, ['a', 'b', 'c'], 'b')).toEqual([{ memberId: 'b', amount: 2 }])
  expect(splitEqual(1, [], 'a')).toEqual([])
})

it('splitWeighted distributes by ratio using largest remainder with payer tie-break', () => {
  const s = splitWeighted(100, [{ memberId: 'a', weight: 1 }, { memberId: 'b', weight: 1 }, { memberId: 'c', weight: 1 }], 'b')
  expect(s).toEqual([{ memberId: 'a', amount: 33 }, { memberId: 'b', amount: 34 }, { memberId: 'c', amount: 33 }])
  const s2 = splitWeighted(1000, [{ memberId: 'a', weight: 2 }, { memberId: 'b', weight: 1 }, { memberId: 'c', weight: 0.5 }], 'a')
  expect(s2.reduce((t, x) => t + x.amount, 0)).toBe(1000)
  expect(s2.find((x) => x.memberId === 'a')!.amount).toBe(571)
  expect(s2.find((x) => x.memberId === 'b')!.amount).toBe(286)
  expect(s2.find((x) => x.memberId === 'c')!.amount).toBe(143)
})

it('splitWeighted ignores invalid/non-positive weights and zero amounts', () => {
  expect(splitWeighted(0, [{ memberId: 'a', weight: 1 }], 'a')).toEqual([])
  expect(splitWeighted(100, [{ memberId: 'a', weight: 0 }, { memberId: 'b', weight: -2 }, { memberId: 'c', weight: NaN }], 'a')).toEqual([])
  expect(splitWeighted(2, [{ memberId: 'a', weight: 1 }, { memberId: 'b', weight: 1 }, { memberId: 'c', weight: 1 }], 'b')).toEqual([{ memberId: 'a', amount: 1 }, { memberId: 'b', amount: 1 }])
})
