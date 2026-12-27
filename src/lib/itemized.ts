import { parseVnd } from './money'
import { splitEqual, splitWeighted } from './split'
import type { Share, TxItemized } from '../types'

export interface ParsedExtraInput {
  amount: number
  percent?: number
  invalid?: boolean
}

export function parseFeeOrDiscount(raw: string, subtotal: number, maxPercent = 100): ParsedExtraInput {
  const s = raw.trim()
  if (!s || s === '0') return { amount: 0 }

  const pctMatch = /^(\d+(?:[.,]\d{1,2})?)\s*%$/.exec(s)
  if (pctMatch) {
    const pct = Number(pctMatch[1].replace(',', '.'))
    if (!Number.isFinite(pct) || pct < 0 || pct > maxPercent) {
      return { amount: 0, invalid: true }
    }
    return { amount: Math.round((subtotal * pct) / 100), percent: pct }
  }

  const parsed = parseVnd(s)
  if (parsed === null) return { amount: 0, invalid: true }
  return { amount: parsed }
}

export interface ItemizedMemberBreakdown {
  memberId: string
  itemSubtotal: number
  adjustment: number
  finalAmount: number
}

export interface ItemizedResult {
  subtotal: number
  total: number
  shares: Share[]
  breakdown: ItemizedMemberBreakdown[]
  allSubtotalsEqual: boolean
  error?: string
}

export function computeItemizedShares(itemized: TxItemized, payerId: string): ItemizedResult {
  const validItems = itemized.items.filter((it) => it.amount > 0 && it.memberIds.length > 0)
  if (validItems.length === 0) {
    return {
      subtotal: 0,
      total: 0,
      shares: [],
      breakdown: [],
      allSubtotalsEqual: true,
      error: 'Thêm ít nhất 1 món có số tiền và người ăn.',
    }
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

  const participants = [...subMap.keys()]
  const allSubtotalsEqual =
    participants.length <= 1 || new Set(participants.map((id) => subMap.get(id) ?? 0)).size === 1

  if (total <= 0) {
    return {
      subtotal,
      total,
      shares: [],
      breakdown: [],
      allSubtotalsEqual,
      error: 'Tổng sau giảm giá phải lớn hơn 0đ.',
    }
  }

  if (participants.length === 0) {
    return {
      subtotal,
      total,
      shares: [],
      breakdown: [],
      allSubtotalsEqual,
      error: 'Chọn người ăn cho các món.',
    }
  }

  const buildResult = (shares: Share[]): ItemizedResult => {
    const shareMap = new Map(shares.map((s) => [s.memberId, s.amount]))
    const breakdown: ItemizedMemberBreakdown[] = participants.map((memberId) => {
      const itemSubtotal = subMap.get(memberId) ?? 0
      const finalAmount = shareMap.get(memberId) ?? 0
      return {
        memberId,
        itemSubtotal,
        adjustment: finalAmount - itemSubtotal,
        finalAmount,
      }
    })
    return { subtotal, total, shares, breakdown, allSubtotalsEqual }
  }

  if (itemized.extraMode === 'proportional') {
    const weights = participants.map((memberId) => ({
      memberId,
      weight: subMap.get(memberId) ?? 0,
    }))
    return buildResult(splitWeighted(total, weights, payerId))
  }

  const netAdj = extraFee - discount
  if (netAdj === 0) {
    return buildResult(
      participants
        .map((memberId) => ({ memberId, amount: subMap.get(memberId) ?? 0 }))
        .filter((s) => s.amount > 0)
    )
  }

  if (netAdj > 0) {
    const adjShares = splitEqual(netAdj, participants, payerId)
    const adjMap = new Map(adjShares.map((s) => [s.memberId, s.amount]))
    return buildResult(
      participants
        .map((memberId) => ({
          memberId,
          amount: (subMap.get(memberId) ?? 0) + (adjMap.get(memberId) ?? 0),
        }))
        .filter((s) => s.amount > 0)
    )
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
    return buildResult(
      splitWeighted(
        total,
        positiveIds.map((memberId) => ({ memberId, weight: remaining.get(memberId) ?? 0 })),
        payerId
      )
    )
  }

  return buildResult(
    participants
      .map((memberId) => ({ memberId, amount: remaining.get(memberId) ?? 0 }))
      .filter((s) => s.amount > 0)
  )
}
