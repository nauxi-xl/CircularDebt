import { expect, it } from 'vitest'
import { splitEqual } from './split'

it('gives the remainder to the payer when included', () => {
  expect(splitEqual(100, ['a', 'b', 'c'], 'b')).toEqual([{ memberId: 'a', amount: 33 }, { memberId: 'b', amount: 34 }, { memberId: 'c', amount: 33 }])
})
it('gives the remainder to the first member otherwise', () => {
  const s = splitEqual(100, ['a', 'b', 'c'], 'x')
  expect(s.map((x) => x.amount)).toEqual([34, 33, 33])
  expect(s.reduce((t, x) => t + x.amount, 0)).toBe(100)
})
