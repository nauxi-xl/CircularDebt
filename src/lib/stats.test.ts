import { expect, it } from 'vitest'
import type { Category, Tx } from '../types'
import { filterByMonth, spendByCategory, spendByMember } from './stats'

const mk = (id: string, kind: Tx['kind'], payerId: string, amount: number, shares: [string, number][], date: string, categoryId: string | null = null): Tx => ({
  id, kind, payerId, amount, categoryId, note: '', date, createdAt: date, shares: shares.map(([memberId, a]) => ({ memberId, amount: a })),
})
const cats: Category[] = [
  { id: 'p', name: 'Ăn uống', parentId: null },
  { id: 'c1', name: 'Cà phê', parentId: 'p' },
  { id: 'c2', name: 'Ăn tối', parentId: 'p' },
]
const txs = [
  mk('1', 'expense', 'a', 30, [['a', 15], ['b', 15]], '2026-01-05', 'c1'),
  mk('2', 'expense', 'b', 70, [['a', 35], ['b', 35]], '2026-01-06', 'c2'),
  mk('3', 'expense', 'a', 10, [['a', 5], ['b', 5]], '2026-02-01', 'p'),
  mk('4', 'expense', 'a', 5, [['a', 5]], '2026-02-02'),
  mk('5', 'loan', 'a', 999, [['b', 999]], '2026-02-03'),
]

it('filterByMonth', () => {
  expect(filterByMonth(txs, '2026-01').map((t) => t.id)).toEqual(['1', '2'])
  expect(filterByMonth(txs, null)).toHaveLength(5)
})
it('spendByMember ignores loans and repayments', () => {
  const r = spendByMember(txs)
  expect(r.find((x) => x.memberId === 'a')).toEqual({ memberId: 'a', paid: 45, used: 60 })
  expect(r.find((x) => x.memberId === 'b')).toEqual({ memberId: 'b', paid: 70, used: 55 })
})
it('spendByCategory groups by parent and uncategorized', () => {
  const r = spendByCategory(txs, cats)
  expect(r[0]).toMatchObject({ id: 'p', name: 'Ăn uống', total: 110 })
  expect(r[0].children).toEqual([{ id: 'c2', name: 'Ăn tối', total: 70 }, { id: 'c1', name: 'Cà phê', total: 30 }])
  expect(r[1]).toMatchObject({ id: null, name: 'Chưa phân loại', total: 5 })
})
it('spendByCategory handles orphan child category without crashing', () => {
  const orphanCats: Category[] = [{ id: 'c1', name: 'Cà phê', parentId: 'missing-parent' }]
  const r = spendByCategory([mk('1', 'expense', 'a', 30, [['a', 30]], '2026-01-05', 'c1')], orphanCats)
  expect(r).toEqual([{ id: 'c1', name: 'Cà phê', total: 30, children: [] }])
})
