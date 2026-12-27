import { describe, expect, it } from 'vitest'
import type { Arrow } from '../types'
import { layoutArrows, type ArrowLayout } from './graphLayout'

const arrow = (from: string, to: string, amount: number, txId: string): Arrow => {
  const entry = {
    txId,
    kind: 'loan' as const,
    categoryId: null,
    note: '',
    from,
    to,
    amount,
    original: amount,
    date: '2026-12-14',
    createdAt: '2026-12-14T00:00:00Z',
  }
  return {
    from,
    to,
    amount,
    entries: [entry],
    directEntries: [entry],
    counterEntries: [],
    adjustments: [],
  }
}

function overlaps(a: ArrowLayout, b: ArrowLayout, pad = 0): boolean {
  return (
    Math.abs(a.lx - b.lx) < (a.lw + b.lw) / 2 + pad &&
    Math.abs(a.ly - b.ly) < (a.lh + b.lh) / 2 + pad
  )
}

describe('layoutArrows', () => {
  it('avoids label overlaps on 4-node crossing diamond with parallel arrows', () => {
    const positions = {
      D: { x: 200, y: 60 },
      L: { x: 340, y: 200 },
      N: { x: 200, y: 340 },
      T: { x: 60, y: 200 },
    }
    const arrows = [
      arrow('L', 'T', 175000, 't1'),
      arrow('L', 'T', 580000, 't2'),
      arrow('D', 'N', 229000, 't3'),
      arrow('L', 'D', 340000, 't4'),
      arrow('L', 'N', 1940899, 't5'),
      arrow('N', 'T', 235000, 't6'),
      arrow('N', 'T', 30000, 't7'),
    ]
    const laid = layoutArrows(arrows, positions)
    expect(laid).toHaveLength(arrows.length)
    for (let i = 0; i < laid.length; i++) {
      for (let j = i + 1; j < laid.length; j++) {
        expect(overlaps(laid[i], laid[j])).toBe(false)
      }
      for (const p of Object.values(positions)) {
        const dx = Math.max(0, Math.abs(laid[i].lx - p.x) - laid[i].lw / 2)
        const dy = Math.max(0, Math.abs(laid[i].ly - p.y) - laid[i].lh / 2)
        expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(8)
      }
    }
  })

  it('separates labels for 3 parallel arrows between the same pair', () => {
    const positions = { A: { x: 60, y: 200 }, B: { x: 340, y: 200 } }
    const arrows = [arrow('A', 'B', 100000, 't1'), arrow('A', 'B', 200000, 't2'), arrow('B', 'A', 50000, 't3')]
    const laid = layoutArrows(arrows, positions)
    expect(laid).toHaveLength(3)
    for (let i = 0; i < laid.length; i++) {
      for (let j = i + 1; j < laid.length; j++) {
        expect(overlaps(laid[i], laid[j])).toBe(false)
      }
    }
  })
})
