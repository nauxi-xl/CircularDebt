import { splitEqual, splitWeighted } from './split'
import type { Share, TxItemized } from '../types'

export interface ItemizedResult {
  subtotal: number
  total: number
  shares: Share[]
  error?: string
}

export function computeItemizedShares(itemized: TxItemized, payerId: string): ItemizedResult {
  const validItems = itemized.items.filter((it) => it.amount > 0 && it.memberIds.length > 0)
  if (validItems.length === 0) {
    return { subtotal: 0, total: 0, shares: [], error: 'Thêm ít nhất 1 món có số tiền và người ăn.' }
  }

  const subMap = new Map<string, number>()
  let subtotal = 0
  for (const it of validItems) {
    subtotal += it.amount
    const parts = splitEqual(it.amount, it.memberIds, payerId)
    for (const p of parts) {
      subMap.set(p.memberId, (subMap.get(p.memberId) ?? 0) + p.amount)
    }
  }

  const extraFee = Math.max(0, Math.round(itemized.extraFee || 0))
  const discount = Math.max(0, Math.round(itemized.discount || 0))
  const total = subtotal + extraFee - discount

  if (total <= 0) {
    return { subtotal, total, shares: [], error: 'Tổng sau giảm giá phải lớn hơn 0đ.' }
  }

  const participants = [...subMap.keys()]
  if (participants.length === 0) {
    return { subtotal, total, shares: [], error: 'Chọn người ăn cho các món.' }
  }

  if (itemized.extraMode === 'proportional') {
    const weights = participants.map((memberId) => ({
      memberId,
      weight: subMap.get(memberId) ?? 0,
    }))
    const shares = splitWeighted(total, weights, payerId)
    return { subtotal, total, shares }
  }

  // Equal split of (extraFee - discount) across all participating members
  const netAdj = extraFee - discount
  if (netAdj === 0) {
    const shares = participants
      .map((memberId) => ({ memberId, amount: subMap.get(memberId) ?? 0 }))
      .filter((s) => s.amount > 0)
    return { subtotal, total, shares }
  }

  if (netAdj > 0) {
    const adjShares = splitEqual(netAdj, participants, payerId)
    const adjMap = new Map(adjShares.map((s) => [s.memberId, s.amount]))
    const shares = participants
      .map((memberId) => ({
        memberId,
        amount: (subMap.get(memberId) ?? 0) + (adjMap.get(memberId) ?? 0),
      }))
      .filter((s) => s.amount > 0)
    return { subtotal, total, shares }
  }

  // Negative adjustment (discount > extraFee): split discount equally, clamp negatives to 0 and redistribute remaining discount proportionally
  const absDisc = -netAdj
  const eqDisc = splitEqual(absDisc, participants, payerId)
  const eqMap = new Map(eqDisc.map((s) => [s.memberId, s.amount]))

  const remaining = new Map<string, number>()
  let leftoverDisc = 0
  for (const id of participants) {
    const raw = (subMap.get(id) ?? 0) - (eqMap.get(id) ?? 0)
    if (raw >= 0) {
      remaining.set(id, raw)
    } else {
      remaining.set(id, 0)
      leftoverDisc += -raw
    }
  }

  if (leftoverDisc > 0) {
    const positiveIds = participants.filter((id) => (remaining.get(id) ?? 0) > 0)
    const shares = splitWeighted(
      total,
      positiveIds.map((memberId) => ({ memberId, weight: remaining.get(memberId) ?? 0 })),
      payerId
    )
    return { subtotal, total, shares }
  }

  const shares = participants
    .map((memberId) => ({ memberId, amount: remaining.get(memberId) ?? 0 }))
    .filter((s) => s.amount > 0)
  return { subtotal, total, shares }
}
