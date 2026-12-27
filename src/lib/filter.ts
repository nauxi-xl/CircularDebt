import type { Tx, TxKind } from '../types'

export interface TxFilter {
  month: string
  from: string
  to: string
  query: string
  memberId: string
  kind: '' | TxKind
  categoryId: string // '' = all, '__none__' = uncategorized
}

export const EMPTY_FILTER: TxFilter = {
  month: '',
  from: '',
  to: '',
  query: '',
  memberId: '',
  kind: '',
  categoryId: '',
}

export function countAdvancedFilters(f: TxFilter): number {
  let n = 0
  if (f.memberId) n++
  if (f.kind) n++
  if (f.categoryId) n++
  if (f.from) n++
  if (f.to) n++
  return n
}

export function filterTxs(txs: Tx[], f: TxFilter): Tx[] {
  const q = f.query.trim().toLowerCase()
  return txs.filter((t) => {
    if (f.month && !t.date.startsWith(f.month)) return false
    if (f.from && t.date < f.from) return false
    if (f.to && t.date > f.to) return false
    if (q && !t.note.toLowerCase().includes(q)) return false
    if (f.kind && t.kind !== f.kind) return false
    if (f.memberId) {
      const involved = t.payerId === f.memberId || t.shares.some((s) => s.memberId === f.memberId)
      if (!involved) return false
    }
    if (f.categoryId) {
      if (f.categoryId === '__none__') {
        if (t.categoryId !== null) return false
      } else if (t.categoryId !== f.categoryId) {
        return false
      }
    }
    return true
  })
}
