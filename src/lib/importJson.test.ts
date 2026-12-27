import { describe, expect, it } from 'vitest'
import { parseImportJson } from './importJson'

describe('parseImportJson', () => {
  it('parses valid export format', () => {
    const raw = JSON.stringify({
      version: 1,
      group: {
        name: 'Đà Lạt',
        members: [{ id: 'm1', name: 'An' }, { id: 'm2', name: 'Bình' }],
        categories: [],
        transactions: [
          {
            id: 't1',
            kind: 'expense',
            payerId: 'm1',
            amount: 100000,
            categoryId: null,
            note: 'Ăn trưa',
            date: '2026-01-01',
            createdAt: '2026-01-01T00:00:00Z',
            shares: [{ memberId: 'm1', amount: 50000 }, { memberId: 'm2', amount: 50000 }],
          },
        ],
      },
    })
    const res = parseImportJson(raw)
    expect(res.groupName).toBe('Đà Lạt')
    expect(res.transactions).toHaveLength(1)
  })

  it('rejects mismatched share sums', () => {
    const bad = JSON.stringify({
      members: [{ id: 'm1', name: 'An' }],
      categories: [],
      transactions: [
        {
          id: 't1',
          kind: 'expense',
          payerId: 'm1',
          amount: 100000,
          categoryId: null,
          note: '',
          date: '2026-01-01',
          createdAt: '2026-01-01T00:00:00Z',
          shares: [{ memberId: 'm1', amount: 50000 }],
        },
      ],
    })
    expect(() => parseImportJson(bad)).toThrow()
  })
})
