import type { Share } from '../types'

export function splitEqual(amount: number, memberIds: string[], payerId: string): Share[] {
  if (memberIds.length === 0) return []
  const base = Math.floor(amount / memberIds.length)
  const rest = amount - base * memberIds.length
  const heir = memberIds.includes(payerId) ? payerId : memberIds[0]
  return memberIds
    .map((memberId) => ({ memberId, amount: base + (memberId === heir ? rest : 0) }))
    .filter((s) => s.amount > 0)
}

export function splitWeighted(amount: number, weights: { memberId: string; weight: number }[], payerId: string): Share[] {
  if (!Number.isSafeInteger(amount) || amount <= 0) return []
  const valid = weights.filter((w) => Number.isFinite(w.weight) && w.weight > 0)
  const totalWeight = valid.reduce((s, w) => s + w.weight, 0)
  if (totalWeight <= 0) return []
  const items = valid.map((w, idx) => {
    const exact = (amount * w.weight) / totalWeight
    const floor = Math.floor(exact)
    return { memberId: w.memberId, idx, amount: floor, rem: exact - floor }
  })
  const rest = amount - items.reduce((s, x) => s + x.amount, 0)
  const ranked = [...items].sort((a, b) =>
    b.rem - a.rem ||
    (a.memberId === payerId ? -1 : b.memberId === payerId ? 1 : 0) ||
    a.idx - b.idx
  )
  for (let i = 0; i < rest; i++) ranked[i].amount += 1
  return items.filter((x) => x.amount > 0).map(({ memberId, amount: a }) => ({ memberId, amount: a }))
}
