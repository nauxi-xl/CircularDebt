import { describe, expect, it } from 'vitest'
import { computeItemizedShares, parseFeeOrDiscount } from './itemized'

describe('parseFeeOrDiscount', () => {
  it('parses percentage against subtotal and VND shorthands', () => {
    expect(parseFeeOrDiscount('10%', 300_000)).toEqual({ amount: 30_000, percent: 10 })
    expect(parseFeeOrDiscount('8.5%', 200_000)).toEqual({ amount: 17_000, percent: 8.5 })
    expect(parseFeeOrDiscount('25k', 300_000)).toEqual({ amount: 25_000 })
    expect(parseFeeOrDiscount('150%', 200_000, 100)).toEqual({ amount: 0, invalid: true })
  })
})

describe('computeItemizedShares', () => {
  it('splits items and allocates extra fee & discount proportionally', () => {
    const res = computeItemizedShares(
      {
        items: [
          { id: '1', name: 'Bún bò', amount: 100_000, memberIds: ['a'] },
          { id: '2', name: 'Cơm tấm', amount: 200_000, memberIds: ['b'] },
        ],
        extraFee: 30_000,
        discount: 0,
        extraMode: 'proportional',
      },
      'a'
    )
    expect(res.error).toBeUndefined()
    expect(res.subtotal).toBe(300_000)
    expect(res.total).toBe(330_000)
    expect(res.allSubtotalsEqual).toBe(false)
    expect(res.shares).toEqual([
      { memberId: 'a', amount: 110_000 },
      { memberId: 'b', amount: 220_000 },
    ])
    expect(res.breakdown).toEqual([
      { memberId: 'a', itemSubtotal: 100_000, adjustment: 10_000, finalAmount: 110_000 },
      { memberId: 'b', itemSubtotal: 200_000, adjustment: 20_000, finalAmount: 220_000 },
    ])
  })

  it('clearly differs between proportional and equal discount when item subtotals differ', () => {
    const baseItems = [
      { id: '1', name: 'Món A', amount: 100_000, memberIds: ['a'] },
      { id: '2', name: 'Món B', amount: 200_000, memberIds: ['b'] },
    ]
    const prop = computeItemizedShares(
      { items: baseItems, extraFee: 0, discount: 30_000, extraMode: 'proportional' },
      'a'
    )
    const eq = computeItemizedShares(
      { items: baseItems, extraFee: 0, discount: 30_000, extraMode: 'equal' },
      'a'
    )
    expect(prop.shares).toEqual([
      { memberId: 'a', amount: 90_000 },
      { memberId: 'b', amount: 180_000 },
    ])
    expect(eq.shares).toEqual([
      { memberId: 'a', amount: 85_000 },
      { memberId: 'b', amount: 185_000 },
    ])
  })

  it('handles large equal discount without negative shares and preserves total', () => {
    const res = computeItemizedShares(
      {
        items: [
          { id: '1', name: 'Nước suối', amount: 10_000, memberIds: ['a'] },
          { id: '2', name: 'Lẩu', amount: 200_000, memberIds: ['b'] },
        ],
        extraFee: 0,
        discount: 50_000,
        extraMode: 'equal',
      },
      'b'
    )
    expect(res.total).toBe(160_000)
    expect(res.shares.every((s) => s.amount > 0)).toBe(true)
    expect(res.shares.reduce((s, x) => s + x.amount, 0)).toBe(160_000)
  })
})
