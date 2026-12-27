import { describe, expect, it } from 'vitest'
import { parseQuickTx } from './quickParse'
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

  it('matches unique Vietnamese given names and strips them cleanly from note', () => {
    const r1 = parseQuickTx('Nghĩa trả lẩu 300k', fullNameMembers, categories, '1')
    expect(r1.ready).toBe(true)
    expect(r1.payerId).toBe('2')
    expect(r1.amount).toBe(300_000)
    expect(r1.participantIds).toEqual(['1', '2', '3', '4'])
    expect(r1.note).toBe('lẩu')

    const r2 = parseQuickTx('Dương trả cafe 120k trừ Nghĩa', fullNameMembers, categories, '1')
    expect(r2.ready).toBe(true)
    expect(r2.payerId).toBe('1')
    expect(r2.participantIds).toEqual(['1', '3', '4'])
    expect(r2.note).toBe('cafe')

    const r3 = parseQuickTx('Minh Anh trả trà sữa 100k', fullNameMembers, categories, '1')
    expect(r3.payerId).toBe('3')
    expect(r3.note).toBe('trà sữa')

    // Ambiguous trailing token "Anh" should not override defaultPayer
    const r4 = parseQuickTx('Anh trả bánh 80k', fullNameMembers, categories, '1')
    expect(r4.payerId).toBe('1')
  })
})
