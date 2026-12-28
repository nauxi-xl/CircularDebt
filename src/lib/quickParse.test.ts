import { describe, expect, it } from 'vitest'
import { parseQuickBatchItems, parseQuickBatchTxs, parseQuickTx } from './quickParse'
import type { Category, Member } from '../types'

const members: Member[] = [
  { id: 'a', name: 'An' },
  { id: 'b', name: 'Bình' },
  { id: 'c', name: 'Chi' },
]

const fullNameMembers: Member[] = [
  { id: '1', name: 'Nguyễn Quốc Dương' },
  { id: '2', name: 'Trần Trọng Nghĩa' },
  { id: '3', name: 'Trần Minh Anh' },
  { id: '4', name: 'Lê Ngọc Anh' },
]

const categories: Category[] = [
  { id: 'cat-food', name: 'Ăn uống', parentId: null },
  { id: 'cat-market', name: 'Siêu thị', parentId: null },
]

const REF_DATE = new Date(2026, 11, 28) // 2026-12-28

describe('parseQuickTx', () => {
  it('parses expense with natural date, math expression, payer and explicit participants', () => {
    const res = parseQuickTx('hôm qua An trả lẩu 45k*3 + 20k cho An Bình Chi', members, categories, 'a', REF_DATE)
    expect(res.ready).toBe(true)
    expect(res.kind).toBe('expense')
    expect(res.date).toBe('2026-12-27')
    expect(res.dateExplicit).toBe(true)
    expect(res.payerId).toBe('a')
    expect(res.amount).toBe(155_000)
    expect(res.participantIds).toEqual(['a', 'b', 'c'])
    expect(res.note).toBe('lẩu')
  })

  it('parses dd/mm date without confusing it with division', () => {
    const res = parseQuickTx('25/12 mua nước 60k', members, categories, 'a', REF_DATE)
    expect(res.ready).toBe(true)
    expect(res.date).toBe('2026-12-25')
    expect(res.dateExplicit).toBe(true)
    expect(res.amount).toBe(60_000)
    expect(res.note).toBe('nước')
  })

  it('parses expense with exclusion keyword and defaults to myMemberId', () => {
    const res = parseQuickTx('Ăn uống 300k trừ Chi', members, categories, 'b', REF_DATE)
    expect(res.ready).toBe(true)
    expect(res.kind).toBe('expense')
    expect(res.payerId).toBe('b')
    expect(res.amount).toBe(300_000)
    expect(res.participantIds).toEqual(['a', 'b'])
    expect(res.categoryId).toBe('cat-food')
  })

  it('parses inline custom split and sums total automatically', () => {
    const res = parseQuickTx('Bình trả cơm An 120k Bình 80k', members, categories, 'a', REF_DATE)
    expect(res.ready).toBe(true)
    expect(res.splitMode).toBe('custom')
    expect(res.payerId).toBe('b')
    expect(res.amount).toBe(200_000)
    expect(res.shares).toEqual([
      { memberId: 'a', amount: 120_000 },
      { memberId: 'b', amount: 80_000 },
    ])
  })

  it('reports mismatch clearly when inline custom split differs from outer total', () => {
    const res = parseQuickTx('lẩu 300k An 100k Bình 100k', members, categories, 'a', REF_DATE)
    expect(res.ready).toBe(false)
    expect(res.amount).toBe(300_000)
    expect(res.reason).toContain('100.000')
  })

  it('parses inline ratio splits (xN and N phần)', () => {
    const r1 = parseQuickTx('An trả phòng 300k An x2 Bình x1', members, categories, 'a', REF_DATE)
    expect(r1.ready).toBe(true)
    expect(r1.splitMode).toBe('ratio')
    expect(r1.amount).toBe(300_000)
    expect(r1.shares).toEqual([
      { memberId: 'a', amount: 200_000 },
      { memberId: 'b', amount: 100_000 },
    ])

    const r2 = parseQuickTx('An trả phòng 300k An 2 phần Bình 1 phần', members, categories, 'a', REF_DATE)
    expect(r2.ready).toBe(true)
    expect(r2.splitMode).toBe('ratio')
    expect(r2.shares).toEqual([
      { memberId: 'a', amount: 200_000 },
      { memberId: 'b', amount: 100_000 },
    ])
  })

  it('guards against Vietnamese accent and compound phrase false positives', () => {
    const r1 = parseQuickTx('Ăn trưa 100k', members, categories, 'b', REF_DATE)
    expect(r1.ready).toBe(true)
    expect(r1.payerId).toBe('b')
    expect(r1.note).toBe('Ăn trưa')

    const r2 = parseQuickTx('Chi tiêu siêu thị 200k', members, categories, 'a', REF_DATE)
    expect(r2.ready).toBe(true)
    expect(r2.payerId).toBe('a')
    expect(r2.categoryId).toBe('cat-market')
    expect(r2.note).toBe('Chi tiêu siêu thị')
  })

  it('supports @member mentions and #category hashtags', () => {
    const res = parseQuickTx('@Bình trả cafe 90k cho @An @Bình #ĂnUống', members, categories, 'a', REF_DATE)
    expect(res.ready).toBe(true)
    expect(res.payerId).toBe('b')
    expect(res.participantIds).toEqual(['a', 'b'])
    expect(res.categoryId).toBe('cat-food')
    expect(res.note).toBe('cafe')
  })

  it('parses loan and repayment cleanly', () => {
    const loan = parseQuickTx('An cho Bình mượn 1.5tr tiền vé', members, categories, 'a', REF_DATE)
    expect(loan.ready).toBe(true)
    expect(loan.kind).toBe('loan')
    expect(loan.payerId).toBe('a')
    expect(loan.otherId).toBe('b')
    expect(loan.amount).toBe(1_500_000)

    const repay = parseQuickTx('Bình trả nợ An 500k', members, categories, 'b', REF_DATE)
    expect(repay.ready).toBe(true)
    expect(repay.kind).toBe('repayment')
    expect(repay.payerId).toBe('b')
    expect(repay.otherId).toBe('a')
    expect(repay.amount).toBe(500_000)
  })

  it('matches unique Vietnamese given names and strips them cleanly from note', () => {
    const r1 = parseQuickTx('Nghĩa trả lẩu 300k', fullNameMembers, categories, '1', REF_DATE)
    expect(r1.ready).toBe(true)
    expect(r1.payerId).toBe('2')
    expect(r1.amount).toBe(300_000)
    expect(r1.participantIds).toEqual(['1', '2', '3', '4'])
    expect(r1.note).toBe('lẩu')

    const r2 = parseQuickTx('Dương trả cafe 120k trừ Nghĩa', fullNameMembers, categories, '1', REF_DATE)
    expect(r2.ready).toBe(true)
    expect(r2.payerId).toBe('1')
    expect(r2.participantIds).toEqual(['1', '3', '4'])
    expect(r2.note).toBe('cafe')

    const r3 = parseQuickTx('Minh Anh trả trà sữa 100k', fullNameMembers, categories, '1', REF_DATE)
    expect(r3.payerId).toBe('3')
    expect(r3.note).toBe('trà sữa')

    const r4 = parseQuickTx('Anh trả bánh 80k', fullNameMembers, categories, '1', REF_DATE)
    expect(r4.payerId).toBe('1')
  })

  it('parses multi-line batch transactions and batch items while skipping blank lines', () => {
    const txBatch = parseQuickBatchTxs(
      'An trả lẩu 300k\n\ndòng lỗi không có tiền\nBình trả cafe 90k',
      members,
      categories,
      'a',
      REF_DATE
    )
    expect(txBatch).toHaveLength(3)
    expect(txBatch[0].draft.ready).toBe(true)
    expect(txBatch[1].draft.ready).toBe(false)
    expect(txBatch[2].draft.ready).toBe(true)

    const itemBatch = parseQuickBatchItems(
      'Lẩu thái 250k\nNước ngọt 60k trừ Chi\nTráng miệng 40k An Bình',
      members
    )
    expect(itemBatch).toHaveLength(3)
    expect(itemBatch[0]).toMatchObject({ name: 'Lẩu thái', amount: 250_000, memberIds: ['a', 'b', 'c'], ready: true })
    expect(itemBatch[1]).toMatchObject({ name: 'Nước ngọt', amount: 60_000, memberIds: ['a', 'b'], ready: true })
    expect(itemBatch[2]).toMatchObject({ name: 'Tráng miệng', amount: 40_000, memberIds: ['a', 'b'], ready: true })
  })
})
