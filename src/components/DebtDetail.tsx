import { formatVnd } from '../lib/money'
import type { Arrow, Member } from '../types'

export default function DebtDetail({ members, arrows, title, empty, notes }: { members: Member[]; arrows: Arrow[]; title: string; empty: boolean; notes: Record<string, string> }) {
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? '?'
  const rows = arrows.flatMap((a) => a.entries).sort((x, y) => y.date.localeCompare(x.date))
  return (
    <div>
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="muted">{empty ? 'Không có khoản nợ nào.' : 'Bấm vào một người hoặc mũi tên để xem chi tiết.'}</p> : (
        <table><thead><tr><th>Ngày</th><th>Nợ</th><th className="n">Số tiền</th></tr></thead>
          <tbody>{rows.map((e, i) => (
            <tr key={e.txId + e.from + i}>
              <td>{e.date || 'Bù trừ'}<div className="muted">{notes[e.txId]}</div></td>
              <td>{name(e.from)} → {name(e.to)}</td>
              <td className="n">{formatVnd(e.amount)}{e.original !== e.amount && <div className="muted">gốc {formatVnd(e.original)}</div>}</td>
            </tr>))}</tbody></table>)}
    </div>
  )
}
