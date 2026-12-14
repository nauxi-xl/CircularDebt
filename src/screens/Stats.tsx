import { useState } from 'react'
import { formatVnd } from '../lib/money'
import { filterByMonth, spendByCategory, spendByMember } from '../lib/stats'
import type { ScreenProps } from './props'

export default function Stats({ data }: ScreenProps) {
  const [month, setMonth] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const months = [...new Set(data.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse()
  const txs = filterByMonth(data.transactions, month)
  const byMember = spendByMember(txs)
  const cats = spendByCategory(txs, data.categories)
  const max = Math.max(1, ...cats.map((c) => c.total))
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? '?'
  if (!cats.length && !byMember.length && !month) return <p className="empty">Chưa có chi tiêu.</p>
  return (
    <div style={{ maxWidth: 640 }}>
      <div className="field"><label htmlFor="mo">Tháng</label>
        <select id="mo" value={month ?? ''} onChange={(e) => setMonth(e.target.value || null)}>
          <option value="">Tất cả</option>{months.map((m) => <option key={m}>{m}</option>)}</select></div>
      <h2>Theo người</h2>
      {byMember.length === 0 ? <p className="empty">Chưa có chi tiêu.</p> : (
        <table><thead><tr><th>Người</th><th className="n">Đã trả</th><th className="n">Đã dùng</th></tr></thead>
          <tbody>{byMember.map((r) => <tr key={r.memberId}><td>{name(r.memberId)}</td><td className="n">{formatVnd(r.paid)}</td><td className="n">{formatVnd(r.used)}</td></tr>)}</tbody></table>)}
      <h2 style={{ marginTop: 20 }}>Theo loại chi</h2>
      {cats.map((c) => (
        <div key={String(c.id)} style={{ marginBottom: 10 }}>
          <button className="bal btn" disabled={!c.children.length} onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
            <span>{c.name}{c.children.length ? (open === c.id ? ' ▾' : ' ▸') : ''}</span><b>{formatVnd(c.total)}</b></button>
          <div className="bar" style={{ width: `${(c.total / max) * 100}%`, marginTop: 4 }} />
          {open === c.id && c.children.map((k) => <div key={k.id} className="row muted" style={{ justifyContent: 'space-between', paddingLeft: 16, marginTop: 4 }}><span>{k.name}</span><span>{formatVnd(k.total)}</span></div>)}
        </div>))}
    </div>
  )
}
