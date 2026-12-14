import type { Share } from '../types'

export function splitEqual(amount: number, memberIds: string[], payerId: string): Share[] {
  const base = Math.floor(amount / memberIds.length)
  const rest = amount - base * memberIds.length
  const heir = memberIds.includes(payerId) ? payerId : memberIds[0]
  return memberIds.map((memberId) => ({ memberId, amount: base + (memberId === heir ? rest : 0) }))
}
