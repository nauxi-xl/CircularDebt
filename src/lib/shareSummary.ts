import type { Arrow, DebtMode, Member } from '../types'
import { formatVnd } from './money'

const MODE_LABELS: Record<DebtMode, string> = {
  raw: 'Từng khoản gốc',
  pairwise: 'Bù trừ từng cặp',
  minimal: 'Tối giản toàn nhóm',
}

export function buildShareSummary(
  groupName: string,
  mode: DebtMode,
  arrows: Arrow[],
  balances: Record<string, number>,
  members: Member[]
): string {
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? '?'
  const lines: string[] = [
    `Tổng kết nợ — ${groupName} (${MODE_LABELS[mode]})`,
    '',
  ]

  if (arrows.length === 0) {
    lines.push('Cả nhóm đã hết nợ nhau.')
  } else {
    lines.push('Các khoản cần chuyển:')
    const sorted = [...arrows].sort((a, b) => b.amount - a.amount)
    for (const a of sorted) {
      lines.push(`• ${name(a.from)} → ${name(a.to)}: ${formatVnd(a.amount)}`)
    }
  }

  const nonZero = members
    .map((m) => ({ name: m.name, bal: balances[m.id] ?? 0 }))
    .filter((x) => x.bal !== 0)
  if (nonZero.length > 0) {
    lines.push('', 'Số dư từng người:')
    for (const x of nonZero) {
      const sign = x.bal > 0 ? '+' : '−'
      lines.push(`• ${x.name}: ${sign}${formatVnd(Math.abs(x.bal))}`)
    }
  }

  return lines.join('\n')
}
