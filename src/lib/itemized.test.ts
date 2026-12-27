import { describe, expect, it } from 'vitest'
import { computeItemizedShares } from './itemized'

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
    expect(res.shares).toEqual([
      { memberId: 'a', amount: 110_000 },
      { memberId: 'b', amount: 220_000 },
    ])
  })

  it('splits extra fee and discount equally across participants', () => {
    const res = computeItemizedShares(
      {
        items: [
          { id: '1', name: 'Món A', amount: 100_000, memberIds: ['a'] },
          { id: '2', name: 'Món B', amount: 200_000, memberIds: ['b'] },
        ],
        extraFee: 20_000,
        discount: 0,
        extraMode: 'equal',
      },
      'a'
    )
    expect(res.total).toBe(320_000)
    expect(res.shares).toEqual([
      { memberId: 'a', amount: 110_000 },
      { memberId: 'b', amount: 210_000 },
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
