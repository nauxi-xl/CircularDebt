import { describe, expect, it } from 'vitest'
import type { GroupData } from '../types'
import { toCsv, toJson } from './export'

const sample: GroupData = {
  name: 'Nhóm test',
  members: [{ id: 'm1', name: 'An' }, { id: 'm2', name: 'Bình' }],
  categories: [{ id: 'c1', name: 'Ăn uống', parentId: null }],
  transactions: [{
    id: 't1', kind: 'expense', payerId: 'm1', amount: 100000, categoryId: 'c1',
    note: '=SUM(A1), "hello"\nline2', date: '2026-02-01', createdAt: '2026-02-01T00:00:00Z',
    shares: [{ memberId: 'm1', amount: 50000 }, { memberId: 'm2', amount: 50000 }],
  }],
}

describe('export', () => {
  it('toCsv includes BOM, escapes quotes/newlines, and neutralizes formula injection', () => {
    const csv = toCsv(sample)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('Ngày,Loại,Người trả,Số tiền (VNĐ),Loại chi,Ghi chú,Chi tiết chia')
    expect(csv).toContain(`"'=SUM(A1), ""hello""\nline2"`)
    expect(csv).toContain('An: 50000; Bình: 50000')
  })

  it('toJson serializes versioned group data', () => {
    const parsed = JSON.parse(toJson(sample)) as { version: number; exportedAt: string; group: GroupData }
    expect(parsed.version).toBe(1)
    expect(typeof parsed.exportedAt).toBe('string')
    expect(parsed.group.name).toBe('Nhóm test')
    expect(parsed.group.transactions).toHaveLength(1)
  })
})
