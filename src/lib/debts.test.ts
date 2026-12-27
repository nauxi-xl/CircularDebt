import { describe, expect, it } from 'vitest'
import type { Arrow, Tx, TxKind } from '../types'
import { analyzeDebts, balances, computeArrows, explainNetting, pairDebtInfo } from './debts'

let n = 0
const tx = (kind: TxKind, payerId: string, amount: number, shares: [string, number][], date: string): Tx => ({
  id: `t${++n}`,
  kind,
  payerId,
  amount,
  categoryId: null,
  note: '',
  date,
  createdAt: `${date}T00:00:0${n % 10}Z`,
  shares: shares.map(([memberId, a]) => ({ memberId, amount: a })),
})
const L1 = () => tx('loan', 'B', 100, [['A', 100]], '2026-01-01')
const L2 = () => tx('loan', 'B', 50, [['A', 50]], '2026-01-02')
const R1 = (amt = 40) => tx('repayment', 'A', amt, [['B', amt]], '2026-01-03')
const simple = (a: Arrow[]) => a.map((x) => `${x.from}>${x.to}:${x.amount}`).sort()

function assertArrowAccountingInvariant(arrows: Arrow[]) {
  for (const a of arrows) {
    const direct = a.directEntries.reduce((s, e) => s + e.amount, 0)
    const counter = a.counterEntries.reduce((s, e) => s + e.amount, 0)
    const adjDelta = a.adjustments.reduce((s, adj) => s + (adj.kind === 'bridge_in' ? adj.amount : -adj.amount), 0)
    expect(direct - counter + adjDelta).toBe(a.amount)
  }
}

describe('balances', () => {
  it('sums to zero', () => {
    const b = balances([L1(), L2(), R1()])
    expect(b.A).toBe(-110)
    expect(b.B).toBe(110)
    expect(Object.values(b).reduce((s, v) => s + v, 0)).toBe(0)
  })
})

describe('computeArrows 3 modes', () => {
  it('merges same-direction debts in pairwise & minimal', () => {
    expect(simple(computeArrows([L1(), L2()], 'pairwise'))).toEqual(['A>B:150'])
    expect(simple(computeArrows([L1(), L2()], 'minimal'))).toEqual(['A>B:150'])
    expect(simple(computeArrows([L1(), L2()], 'raw'))).toEqual(['A>B:100', 'A>B:50'])
  })

  it('nets a pair in pairwise mode and drops zero pairs', () => {
    expect(simple(computeArrows([L1(), L2(), R1()], 'pairwise'))).toEqual(['A>B:110'])
    expect(computeArrows([L1(), R1(100)], 'pairwise')).toEqual([])
  })

  it('keeps every entry in raw mode', () => {
    expect(simple(computeArrows([L1(), L2(), R1()], 'raw'))).toEqual(['A>B:100', 'A>B:50', 'B>A:40'])
  })

  it('handles user example 1: A->B 100, B->C 100, C->B 100 => A->C 0, A->B 100', () => {
    const txs = [
      tx('loan', 'B', 100, [['A', 100]], '2026-02-01'),
      tx('loan', 'C', 100, [['B', 100]], '2026-02-02'),
      tx('loan', 'B', 100, [['C', 100]], '2026-02-03'),
    ]
    const res = analyzeDebts(txs)
    expect(simple(res.pairwiseArrows)).toEqual(['A>B:100'])
    expect(simple(res.minimalArrows)).toEqual(['A>B:100'])
    expect(res.explanation.pairwiseSteps).toHaveLength(1)
    assertArrowAccountingInvariant(res.pairwiseArrows)
    assertArrowAccountingInvariant(res.minimalArrows)
  })

  it('handles user example 2: A->B 100, B->C 60, C->B 80 => A->B 100, C->B 20', () => {
    const txs = [
      tx('loan', 'B', 100, [['A', 100]], '2026-02-01'),
      tx('loan', 'C', 60, [['B', 60]], '2026-02-02'),
      tx('loan', 'B', 80, [['C', 80]], '2026-02-03'),
    ]
    const res = analyzeDebts(txs)
    expect(simple(res.pairwiseArrows)).toEqual(['A>B:100', 'C>B:20'])
    expect(simple(res.minimalArrows)).toEqual(['A>B:100', 'C>B:20'])
    assertArrowAccountingInvariant(res.pairwiseArrows)
    assertArrowAccountingInvariant(res.minimalArrows)
  })

  it('cancels an even 3-cycle completely', () => {
    const txs = [
      tx('loan', 'A', 10, [['B', 10]], '2026-02-01'),
      tx('loan', 'B', 10, [['C', 10]], '2026-02-02'),
      tx('loan', 'C', 10, [['A', 10]], '2026-02-03'),
    ]
    const res = analyzeDebts(txs)
    expect(res.pairwiseArrows).toHaveLength(3)
    expect(res.minimalArrows).toEqual([])
    expect(res.explanation.cycles).toHaveLength(1)
    expect(res.explanation.stage2FlowSaved).toBe(30)
  })

  it('reduces uneven 3-cycle & acyclic chain with exact 3-stage accounting invariant', () => {
    const txs = [
      tx('loan', 'B', 100, [['A', 100]], '2026-02-01'),
      tx('loan', 'C', 70, [['B', 70]], '2026-02-02'),
      tx('loan', 'A', 50, [['C', 50]], '2026-02-03'),
    ]
    const res = analyzeDebts(txs)
    expect(res.explanation.rawTotal - res.explanation.stage1FlowSaved).toBe(res.explanation.pairwiseTotal)
    expect(res.explanation.pairwiseTotal - res.explanation.stage2FlowSaved - res.explanation.stage3FlowSaved).toBe(
      res.explanation.netTotal
    )
    expect(res.explanation.cycles).toHaveLength(1)
    expect(res.explanation.bridges).toHaveLength(1)
    expect(simple(res.minimalArrows)).toEqual(['A>B:30', 'A>C:20'])
    assertArrowAccountingInvariant(res.pairwiseArrows)
    assertArrowAccountingInvariant(res.minimalArrows)
  })

  it('handles acyclic chain A->B 100, B->C 60 via Stage 3 bridge explanation', () => {
    const txs = [
      tx('loan', 'B', 100, [['A', 100]], '2026-02-01'),
      tx('loan', 'C', 60, [['B', 60]], '2026-02-02'),
    ]
    const res = analyzeDebts(txs)
    expect(res.explanation.cycles).toEqual([])
    expect(res.explanation.bridges).toHaveLength(1)
    expect(simple(res.minimalArrows)).toEqual(['A>B:40', 'A>C:60'])
    assertArrowAccountingInvariant(res.minimalArrows)
  })

  it('detects overpayment reversal when repayment exceeds debt', () => {
    const txs = [
      tx('loan', 'B', 100, [['A', 100]], '2026-02-01'),
      tx('repayment', 'A', 150, [['B', 150]], '2026-02-02'),
    ]
    const res = analyzeDebts(txs)
    expect(simple(res.minimalArrows)).toEqual(['B>A:50'])
    expect(res.minimalArrows[0].overpaymentAmount).toBe(50)
    assertArrowAccountingInvariant(res.minimalArrows)
  })

  it('ignores the payer share of an expense', () => {
    const a = computeArrows([tx('expense', 'A', 90, [['A', 30], ['B', 30], ['C', 30]], '2026-03-01')], 'minimal')
    expect(simple(a)).toEqual(['B>A:30', 'C>A:30'])
  })
})

describe('explainNetting & pairDebtInfo', () => {
  it('reports consistent totals and pairDebtInfo', () => {
    const txs = [
      tx('loan', 'B', 100, [['A', 100]], '2026-02-01'),
      tx('loan', 'C', 60, [['B', 60]], '2026-02-02'),
    ]
    const exp = explainNetting(txs)
    expect(exp.rawTotal).toBe(160)
    expect(exp.netTotal).toBe(100)
    expect(exp.savedAmount).toBe(60)

    const infoAB = pairDebtInfo(txs, 'A', 'B')
    expect(infoAB.pairwiseOwed).toBe(100)
    expect(infoAB.minimalOwed).toBe(40)

    const infoBA = pairDebtInfo(txs, 'B', 'A')
    expect(infoBA.pairwiseReverse).toBe(100)
    expect(infoBA.pairwiseOwed).toBe(0)
  })
})
