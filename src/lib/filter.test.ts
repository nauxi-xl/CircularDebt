import { expect, it } from 'vitest'
import type { Tx } from '../types'
import { EMPTY_FILTER, filterTxs } from './filter'

const tx = (id: string, date: string, note: string): Tx => ({
  id, kind: 'expense', payerId: 'a', amount: 100, categoryId: null, note, date, createdAt: date, shares: [{ memberId: 'b', amount: 100 }],
})

const list = [
  tx('1', '2026-01-10', 'Cà phê sáng'),
  tx('2', '2026-01-20', 'Ăn tối Đà Lạt'),
  tx('3', '2026-02-05', 'Vé xe Đà Lạt'),
]

it('returns all with empty filter', () => {
  expect(filterTxs(list, EMPTY_FILTER)).toHaveLength(3)
})

it('filters by month, date range, and case-insensitive note query', () => {
  expect(filterTxs(list, { ...EMPTY_FILTER, month: '2026-01' }).map((t) => t.id)).toEqual(['1', '2'])
  expect(filterTxs(list, { ...EMPTY_FILTER, from: '2026-01-15', to: '2026-02-05' }).map((t) => t.id)).toEqual(['2', '3'])
  expect(filterTxs(list, { ...EMPTY_FILTER, query: 'đà lạt' }).map((t) => t.id)).toEqual(['2', '3'])
})
