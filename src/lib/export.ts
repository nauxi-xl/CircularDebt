import type { GroupData } from '../types'

const KIND_LABEL: Record<string, string> = { expense: 'Chi chung', loan: 'Cho mượn', repayment: 'Trả nợ' }

function csvCell(v: string | number): string {
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(data: GroupData): string {
  const mName = new Map(data.members.map((m) => [m.id, m.name]))
  const cName = new Map(data.categories.map((c) => [c.id, c.name]))
  const header = ['Ngày', 'Loại', 'Người trả', 'Số tiền (VNĐ)', 'Loại chi', 'Ghi chú', 'Chi tiết chia'].map(csvCell).join(',')
  const rows = [...data.transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .map((t) => {
      const shares = t.shares.map((s) => `${mName.get(s.memberId) ?? '?'}: ${s.amount}`).join('; ')
      return [
        t.date,
        KIND_LABEL[t.kind] ?? t.kind,
        mName.get(t.payerId) ?? '?',
        t.amount,
        t.categoryId ? (cName.get(t.categoryId) ?? '') : '',
        t.note,
        shares,
      ].map(csvCell).join(',')
    })
  return '\uFEFF' + [header, ...rows].join('\r\n')
}

export function toJson(data: GroupData): string {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), group: data }, null, 2)
}
