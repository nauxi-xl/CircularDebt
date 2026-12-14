import type { Arrow, DebtEntry, Tx } from '../types'

export function balances(txs: Tx[]): Record<string, number> {
  const b: Record<string, number> = {}
  for (const t of txs) {
    b[t.payerId] = (b[t.payerId] ?? 0) + t.amount
    for (const s of t.shares) b[s.memberId] = (b[s.memberId] ?? 0) - s.amount
  }
  return b
}

function entriesOf(txs: Tx[]): DebtEntry[] {
  const out: DebtEntry[] = []
  for (const t of txs) {
    for (const s of t.shares) {
      if (s.memberId === t.payerId || s.amount <= 0) continue
      out.push({ txId: t.id, from: s.memberId, to: t.payerId, amount: s.amount, original: s.amount, date: t.date, createdAt: t.createdAt })
    }
  }
  return out.sort((x, y) => x.date.localeCompare(y.date) || x.createdAt.localeCompare(y.createdAt) || x.txId.localeCompare(y.txId))
}

const sum = (es: DebtEntry[]) => es.reduce((s, e) => s + e.amount, 0)

export function computeArrows(txs: Tx[], opts: { detail: boolean; netting: boolean }): Arrow[] {
  const entries = entriesOf(txs)
  if (opts.detail && !opts.netting) return entries.map((e) => ({ from: e.from, to: e.to, amount: e.amount, entries: [e] }))

  const pairs = new Map<string, DebtEntry[]>()
  for (const e of entries) {
    const key = [e.from, e.to].sort().join('|')
    pairs.set(key, [...(pairs.get(key) ?? []), e])
  }
  const arrows: Arrow[] = []
  for (const es of pairs.values()) {
    const [x, y] = [es[0].from, es[0].to]
    const xy = es.filter((e) => e.from === x)
    const yx = es.filter((e) => e.from === y)
    const diff = sum(xy) - sum(yx)
    if (diff === 0) continue
    const [major, minor] = diff > 0 ? [xy, yx] : [yx, xy]
    const from = major[0].from
    const to = major[0].to
    if (!opts.detail) {
      arrows.push({ from, to, amount: Math.abs(diff), entries: es })
      continue
    }
    let offset = sum(minor)
    for (const e of major) {
      const cut = Math.min(offset, e.amount)
      offset -= cut
      if (e.amount - cut > 0) arrows.push({ from, to, amount: e.amount - cut, entries: [{ ...e, amount: e.amount - cut }] })
    }
  }
  return arrows
}
