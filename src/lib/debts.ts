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

// Greedy minimum cash flow: largest debtor pays largest creditor until all balances are 0.
// detail: each arrow is split into the original entries (oldest first reduced), plus a remainder for indirect debt.
function minimalArrows(txs: Tx[], detail: boolean): Arrow[] {
  const bal = balances(txs)
  const entries = entriesOf(txs)
  const side = (sign: number) => Object.entries(bal).filter(([, v]) => v * sign > 0).map(([id, v]) => ({ id, v: Math.abs(v) }))
  const debtors = side(-1), creditors = side(1)
  const out: Arrow[] = []
  while (debtors.length && creditors.length) {
    debtors.sort((a, b) => b.v - a.v)
    creditors.sort((a, b) => b.v - a.v)
    const d = debtors[0], c = creditors[0]
    const amount = Math.min(d.v, c.v)
    const synth = (a: number): DebtEntry => ({ txId: '', from: d.id, to: c.id, amount: a, original: a, date: '', createdAt: '' })
    if (!detail) {
      const pair = entries.filter((e) => (e.from === d.id && e.to === c.id) || (e.from === c.id && e.to === d.id))
      out.push({ from: d.id, to: c.id, amount, entries: pair.length ? pair : [synth(amount)] })
    } else {
      const direct = entries.filter((e) => e.from === d.id && e.to === c.id)
      let cut = Math.max(0, sum(direct) - amount) // cancelled amount comes off the oldest entries first
      for (const e of direct) {
        const c2 = Math.min(cut, e.amount)
        cut -= c2
        if (e.amount > c2) out.push({ from: d.id, to: c.id, amount: e.amount - c2, entries: [{ ...e, amount: e.amount - c2 }] })
      }
      const left = Math.max(0, amount - sum(direct))
      if (left > 0) out.push({ from: d.id, to: c.id, amount: left, entries: [synth(left)] })
    }
    d.v -= amount; c.v -= amount
    if (d.v === 0) debtors.shift()
    if (c.v === 0) creditors.shift()
  }
  return out
}

export function computeArrows(txs: Tx[], opts: { detail: boolean; netting: boolean }): Arrow[] {
  if (opts.netting) return minimalArrows(txs, opts.detail)
  const entries = entriesOf(txs)
  if (opts.detail) return entries.map((e) => ({ from: e.from, to: e.to, amount: e.amount, entries: [e] }))

  const pairs = new Map<string, DebtEntry[]>()
  for (const e of entries) {
    const key = [e.from, e.to].sort().join('|')
    pairs.set(key, [...(pairs.get(key) ?? []), e])
  }
  const arrows: Arrow[] = []
  for (const es of pairs.values()) {
    const [x, y] = [es[0].from, es[0].to]
    const diff = sum(es.filter((e) => e.from === x)) - sum(es.filter((e) => e.from === y))
    if (diff === 0) continue
    arrows.push(diff > 0 ? { from: x, to: y, amount: diff, entries: es } : { from: y, to: x, amount: -diff, entries: es })
  }
  return arrows
}
