import type { NettingCycle } from './debts'
import type { Arrow, Member, Tx } from '../types'

export function buildCycleCancelTxs(
  cycle: NettingCycle,
  memberNames: Map<string, string>,
  date: string,
  updatedByName?: string | null
): Omit<Tx, 'id' | 'createdAt'>[] {
  const pathLabel = cycle.path.map((id) => memberNames.get(id) ?? '?').join(' → ')
  const note = `Triệt tiêu vòng ${pathLabel} (0đ)`.slice(0, 500)
  return cycle.edges.map((edge) => ({
    kind: 'repayment' as const,
    payerId: edge.from,
    amount: cycle.amount,
    categoryId: null,
    note,
    date,
    isNettingSettlement: true,
    updatedByName: updatedByName ?? undefined,
    shares: [{ memberId: edge.to, amount: cycle.amount }],
  }))
}

export function buildEgoGraph(
  myMemberId: string,
  members: Member[],
  arrows: Arrow[],
  canvasSize = 400
): {
  members: Member[]
  arrows: Arrow[]
  positions: Record<string, { x: number; y: number }>
} {
  const egoArrows = arrows.filter((a) => a.from === myMemberId || a.to === myMemberId)
  const peerIds = new Set<string>()
  for (const a of egoArrows) {
    if (a.from !== myMemberId) peerIds.add(a.from)
    if (a.to !== myMemberId) peerIds.add(a.to)
  }

  const me = members.find((m) => m.id === myMemberId)
  const peers = members.filter((m) => peerIds.has(m.id))
  const egoMembers = me ? [me, ...peers] : peers

  const center = canvasSize / 2
  const positions: Record<string, { x: number; y: number }> = {}
  if (me) positions[me.id] = { x: center, y: center }

  const radius = peers.length > 6 ? 136 : 128
  peers.forEach((p, idx) => {
    const angle = (2 * Math.PI * idx) / Math.max(1, peers.length) - Math.PI / 2
    positions[p.id] = {
      x: center + radius * Math.cos(angle),
      y: center + radius * Math.sin(angle),
    }
  })

  return { members: egoMembers, arrows: egoArrows, positions }
}
