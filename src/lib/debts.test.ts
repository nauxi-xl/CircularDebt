import { describe, expect, it } from 'vitest'
import type { Tx, TxKind } from '../types'
import { balances, computeArrows } from './debts'

let n = 0
const tx = (kind: TxKind, payerId: string, amount: number, shares: [string, number][], date: string): Tx => ({
  id: `t${++n}`, kind, payerId, amount, categoryId: null, note: '', date,
  createdAt: `${date}T00:00:0${n % 10}Z`, shares: shares.map(([memberId, a]) => ({ memberId, amount: a })),
})
const L1 = () => tx('loan', 'B', 100, [['A', 100]], '2026-01-01')
const L2 = () => tx('loan', 'B', 50, [['A', 50]], '2026-01-02')
const R1 = (amt = 40) => tx('repayment', 'A', amt, [['B', amt]], '2026-01-03')
const simple = (a: ReturnType<typeof computeArrows>) => a.map((x) => `${x.from}>${x.to}:${x.amount}`)

describe('balances', () => {
  it('sums to zero', () => {
    const b = balances([L1(), L2(), R1()])
    expect(b.A).toBe(-110)
    expect(b.B).toBe(110)
    expect(Object.values(b).reduce((s, v) => s + v, 0)).toBe(0)
  })
})

describe('computeArrows', () => {
  it('merges same-direction debts', () => {
    const a = computeArrows([L1(), L2()], { detail: false, netting: true })
    expect(simple(a)).toEqual(['A>B:150'])
    expect(a[0].entries).toHaveLength(2)
  })
  it('nets a pair', () => {
    const a = computeArrows([L1(), L2(), R1()], { detail: false, netting: true })
    expect(simple(a)).toEqual(['A>B:110'])
    expect(a[0].entries).toHaveLength(3)
  })
  it('drops zero-difference pairs', () => {
    expect(computeArrows([L1(), R1(100)], { detail: false, netting: true })).toEqual([])
  })
  it('detail without netting keeps every entry', () => {
    const a = computeArrows([L1(), L2(), R1()], { detail: true, netting: false })
    expect(simple(a)).toEqual(['A>B:100', 'A>B:50', 'B>A:40'])
  })
  it('detail with netting subtracts oldest first', () => {
    const a = computeArrows([L1(), L2(), R1()], { detail: true, netting: true })
    expect(simple(a)).toEqual(['A>B:60', 'A>B:50'])
    expect(a[0].entries[0].original).toBe(100)
  })
  it('detail with netting can remove an entry entirely', () => {
    const a = computeArrows([L1(), L2(), R1(120)], { detail: true, netting: true })
    expect(simple(a)).toEqual(['A>B:30'])
    expect(a[0].entries[0].original).toBe(50)
  })
  it('cancels an even circular debt', () => {
    const txs = [tx('loan', 'A', 10, [['B', 10]], '2026-02-01'), tx('loan', 'B', 10, [['C', 10]], '2026-02-02'), tx('loan', 'C', 10, [['A', 10]], '2026-02-03')]
    expect(computeArrows(txs, { detail: false, netting: true })).toEqual([])
    expect(computeArrows(txs, { detail: true, netting: true })).toEqual([])
  })
  it('detail mode also reduces an uneven cycle', () => {
    const txs = [tx('loan', 'B', 100, [['A', 100]], '2026-02-01'), tx('loan', 'C', 70, [['B', 70]], '2026-02-02'), tx('loan', 'A', 50, [['C', 50]], '2026-02-03')]
    expect(simple(computeArrows(txs, { detail: true, netting: true })).sort()).toEqual(['A>B:30', 'A>C:20'])
  })
  it('reduces an uneven cycle to the minimal transfers', () => {
    const txs = [tx('loan', 'B', 100, [['A', 100]], '2026-02-01'), tx('loan', 'C', 70, [['B', 70]], '2026-02-02'), tx('loan', 'A', 50, [['C', 50]], '2026-02-03')]
    expect(simple(computeArrows(txs, { detail: false, netting: true })).sort()).toEqual(['A>B:30', 'A>C:20'])
  })
  it('ignores the payer share of an expense', () => {
    const a = computeArrows([tx('expense', 'A', 90, [['A', 30], ['B', 30], ['C', 30]], '2026-03-01')], { detail: false, netting: true })
    expect(simple(a).sort()).toEqual(['B>A:30', 'C>A:30'])
    expect(a.every((x) => x.from !== x.to)).toBe(true)
  })
})
