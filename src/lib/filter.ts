import type { Tx } from '../types'

export interface TxFilter {
  month: string
  from: string
  to: string
  query: string
}

export const EMPTY_FILTER: TxFilter = { month: '', from: '', to: '', query: '' }

export function filterTxs(txs: Tx[], f: TxFilter): Tx[] {
  const q = f.query.trim().toLowerCase()
  return txs.filter((t) =>
    (!f.month || t.date.startsWith(f.month)) &&
    (!f.from || t.date >= f.from) &&
    (!f.to || t.date <= f.to) &&
    (!q || t.note.toLowerCase().includes(q))
  )
}
