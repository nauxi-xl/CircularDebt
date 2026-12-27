import { describe, expect, it } from 'vitest'
import { analyzeDebts } from './debts'
import { buildCycleCancelTxs, buildEgoGraph } from './nettingActions'
import type { Arrow, Member, Tx } from '../types'

const members: Member[] = [
  { id: 'a', name: 'An' },
  { id: 'b', name: 'Bình' },
  { id: 'c', name: 'Chi' },
  { id: 'd', name: 'Dũng' },
]

describe('buildCycleCancelTxs', () => {
  it('cancels a 3-way cycle cleanly while keeping net balances 100% unchanged', () => {
    const txs: Tx[] = [
      { id: '1', kind: 'loan', payerId: 'b', amount: 100_000, categoryId: null, note: '', date: '2026-12-27', createdAt: '1', shares: [{ memberId: 'a', amount: 100_000 }] },
      { id: '2', kind: 'loan', payerId: 'c', amount: 80_000, categoryId: null, note: '', date: '2026-12-27', createdAt: '2', shares: [{ memberId: 'b', amount: 80_000 }] },
      { id: '3', kind: 'loan', payerId: 'a', amount: 50_000, categoryId: null, note: '', date: '2026-12-27', createdAt: '3', shares: [{ memberId: 'c', amount: 50_000 }] },
    ]
    const before = analyzeDebts(txs)
    expect(before.explanation.cycles.length).toBe(1)
    const cycle = before.explanation.cycles[0]

    const cancelDrafts = buildCycleCancelTxs(
      cycle,
      new Map(members.map((m) => [m.id, m.name])),
      '2026-12-27',
      'An'
    )
    expect(cancelDrafts).toHaveLength(3)
    expect(cancelDrafts.every((t) => t.kind === 'repayment' && t.amount === 50_000 && t.isNettingSettlement)).toBe(true)

    const merged: Tx[] = [
      ...txs,
      ...cancelDrafts.map((d, i) => ({ ...d, id: `cancel-${i}`, createdAt: `9${i}` })),
    ]
    const after = analyzeDebts(merged)
    expect(after.balances).toEqual(before.balances)
    expect(after.explanation.cycles).toHaveLength(0)
    expect(after.pairwiseArrows.map((a) => `${a.from}->${a.to}:${a.amount}`).sort()).toEqual([
      'a->b:50000',
      'b->c:30000',
    ])
  })
})

describe('buildEgoGraph', () => {
  it('filters arrows around myMemberId and places me at center', () => {
    const arrows: Arrow[] = [
      { from: 'a', to: 'b', amount: 50_000, entries: [], directEntries: [], counterEntries: [], adjustments: [] },
      { from: 'c', to: 'a', amount: 20_000, entries: [], directEntries: [], counterEntries: [], adjustments: [] },
      { from: 'c', to: 'd', amount: 90_000, entries: [], directEntries: [], counterEntries: [], adjustments: [] },
    ]
    const ego = buildEgoGraph('a', members, arrows, 400)
    expect(ego.arrows).toHaveLength(2)
    expect(ego.members.map((m) => m.id)).toEqual(['a', 'b', 'c'])
    expect(ego.positions.a).toEqual({ x: 200, y: 200 })
  })
})
