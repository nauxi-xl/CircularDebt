import type { Category, Tx } from '../types'

export const filterByMonth = (txs: Tx[], month: string | null): Tx[] =>
  month ? txs.filter((t) => t.date.startsWith(month)) : txs

export function spendByMember(txs: Tx[]): { memberId: string; paid: number; used: number }[] {
  const m = new Map<string, { memberId: string; paid: number; used: number }>()
  const row = (id: string) => m.get(id) ?? m.set(id, { memberId: id, paid: 0, used: 0 }).get(id)!
  for (const t of txs) {
    if (t.kind !== 'expense') continue
    row(t.payerId).paid += t.amount
    for (const s of t.shares) row(s.memberId).used += s.amount
  }
  return [...m.values()]
}

export interface CategoryRow { id: string | null; name: string; total: number; children: { id: string; name: string; total: number }[] }

export function spendByCategory(txs: Tx[], categories: Category[]): CategoryRow[] {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const parents = new Map<string | null, CategoryRow>()
  const kids = new Map<string, number>()
  let uncategorized = 0
  for (const t of txs) {
    if (t.kind !== 'expense') continue
    const c = t.categoryId ? byId.get(t.categoryId) : undefined
    if (!c) { uncategorized += t.amount; continue }
    const pid = c.parentId ?? c.id
    const p = byId.get(pid) ?? c
    const row = parents.get(p.id) ?? { id: p.id, name: p.name, total: 0, children: [] }
    row.total += t.amount
    parents.set(p.id, row)
    if (c.parentId && byId.has(c.parentId)) kids.set(c.id, (kids.get(c.id) ?? 0) + t.amount)
  }
  for (const [cid, total] of kids) {
    const c = byId.get(cid)!
    parents.get(c.parentId)!.children.push({ id: cid, name: c.name, total })
  }
  const rows = [...parents.values()]
  if (uncategorized) rows.push({ id: null, name: 'Chưa phân loại', total: uncategorized, children: [] })
  rows.forEach((r) => r.children.sort((a, b) => b.total - a.total))
  return rows.sort((a, b) => b.total - a.total)
}
