import { describe, expect, it } from 'vitest'
import { parseQuickTx } from './quickParse'
import type { Category, Member } from '../types'

const members: Member[] = [
  { id: 'a', name: 'An' },
  { id: 'b', name: 'Bình' },
  { id: 'c', name: 'Chi' },
]

const categories: Category[] = [
  { id: 'cat-food', name: 'Ăn uống', parentId: null },
]

describe('parseQuickTx', () => {
  it('parses expense with payer and explicit participants', () => {
    const res = parseQuickTx('An trả lẩu 450k cho An Bình Chi', members, categories, 'a')
    expect(res.ready).toBe(true)
    expect(res.kind).toBe('expense')
    expect(res.payerId).toBe('a')
    expect(res.amount).toBe(450_000)
    expect(res.participantIds).toEqual(['a', 'b', 'c'])
    expect(res.note).toBe('lẩu')
  })

  it('parses expense with exclusion keyword and defaults to myMemberId', () => {
    const res = parseQuickTx('Ăn uống 300k trừ Chi', members, categories, 'b')
    expect(res.ready).toBe(true)
    expect(res.kind).toBe('expense')
    expect(res.payerId).toBe('b')
    expect(res.amount).toBe(300_000)
    expect(res.participantIds).toEqual(['a', 'b'])
    expect(res.categoryId).toBe('cat-food')
  })

  it('parses loan and repayment cleanly', () => {
    const loan = parseQuickTx('An cho Bình mượn 1.5tr tiền vé', members, categories, 'a')
    expect(loan.ready).toBe(true)
    expect(loan.kind).toBe('loan')
    expect(loan.payerId).toBe('a')
    expect(loan.otherId).toBe('b')
    expect(loan.amount).toBe(1_500_000)

    const repay = parseQuickTx('Bình trả nợ An 500k', members, categories, 'b')
    expect(repay.ready).toBe(true)
    expect(repay.kind).toBe('repayment')
    expect(repay.payerId).toBe('b')
    expect(repay.otherId).toBe('a')
    expect(repay.amount).toBe(500_000)
  })
})
