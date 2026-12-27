import { describe, expect, it } from 'vitest'
import type { Tx } from '../types'
import { EMPTY_FILTER, filterTxs } from './filter'

const sample: Tx[] = [
  {
    id: '1',
    kind: 'expense',
    payerId: 'A',
    amount: 100,
    categoryId: 'cat1',
    note: 'Cà phê sáng',
    date: '2026-01-10',
    createdAt: '2026-01-10T01:00:00Z',
    shares: [{ memberId: 'A', amount: 50 }, { memberId: 'B', amount: 50 }],
  },
  {
    id: '2',
    kind: 'repayment',
    payerId: 'B',
    amount: 50,
    categoryId: null,
    note: 'Trả tiền',
    date: '2026-02-05',
    createdAt: '2026-02-05T01:00:00Z',
    shares: [{ memberId: 'A', amount: 50 }],
  },
]

describe('filterTxs', () => {
  it('filters by month, date range, and query', () => {
    expect(filterTxs(sample, EMPTY_FILTER)).toHaveLength(2)
    expect(filterTxs(sample, { ...EMPTY_FILTER, month: '2026-01' })).toHaveLength(1)
    expect(filterTxs(sample, { ...EMPTY_FILTER, query: 'CÀ PHÊ' })).toHaveLength(1)
  })

  it('filters by member, kind, and category', () => {
    expect(filterTxs(sample, { ...EMPTY_FILTER, kind: 'repayment' })).toHaveLength(1)
    expect(filterTxs(sample, { ...EMPTY_FILTER, categoryId: 'cat1' })).toHaveLength(1)
    expect(filterTxs(sample, { ...EMPTY_FILTER, categoryId: '__none__' })).toHaveLength(1)
    expect(filterTxs(sample, { ...EMPTY_FILTER, memberId: 'B' })).toHaveLength(2)
  })
})
