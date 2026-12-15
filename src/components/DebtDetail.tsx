import { useState } from 'react'
import type { NettingExplanation } from '../lib/debts'
import { formatVnd } from '../lib/money'
import { VIETNAM_BANKS, buildVietQrUrl } from '../lib/vietqr'
import type { Arrow, Member } from '../types'

interface Props {
  members: Member[]
  arrows: Arrow[]
  selectedArrow: Arrow | null
  title: string
  empty: boolean
  notes: Record<string, string>
  onSettle?: (a: Arrow) => void
  nettingInfo?: NettingExplanation | null
}

export default function DebtDetail({ members, arrows, selectedArrow, title, empty, notes, onSettle, nettingInfo }: Props) {
  const [showQr, setShowQr] = useState(true)
  const [showNet, setShowNet] = useState(false)
  const [copiedStk, setCopiedStk] = useState(false)
  const member = (id: string) => members.find((m) => m.id === id)
  const name = (id: string) => member(id)?.name ?? '?'
  const rows = arrows.flatMap((a) => a.entries).sort((x, y) => y.date.localeCompare(x.date))

  const receiver = selectedArrow ? member(selectedArrow.to) : undefined
  const qrUrl = selectedArrow && receiver
    ? buildVietQrUrl({
      bankBin: receiver.bankBin,
      bankAccount: receiver.bankAccount,
      bankAccountName: receiver.bankAccountName,
      amount: selectedArrow.amount,
      info: `${name(selectedArrow.from)} tra ${name(selectedArrow.to)}`,
    })
    : null
  const bankLabel = receiver?.bankBin ? (VIETNAM_BANKS.find((b) => b.bin === receiver.bankBin)?.shortName ?? receiver.bankBin) : ''

  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        {selectedArrow && onSettle && (
          <button className="btn primary" onClick={() => onSettle(selectedArrow)}>Đã trả</button>
        )}
      </div>

      {selectedArrow && receiver && (
        <div className="qr-box">
          {qrUrl ? (
            <>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <div><b>{bankLabel}</b> · {receiver.bankAccount}</div>
                  {receiver.bankAccountName && <div className="muted">{receiver.bankAccountName}</div>}
                </div>
                <div className="row">
                  <button type="button" className="btn" onClick={async () => {
                    try { await navigator.clipboard.writeText(receiver.bankAccount ?? ''); setCopiedStk(true); setTimeout(() => setCopiedStk(false), 1500) } catch { /* ignore */ }
                  }}>{copiedStk ? 'Đã chép' : 'Chép STK'}</button>
                  <button type="button" className="btn" onClick={() => setShowQr(!showQr)}>{showQr ? 'Ẩn QR' : 'Hiện QR'}</button>
                </div>
              </div>
              {showQr && <img src={qrUrl} alt={`VietQR ${name(selectedArrow.to)}`} />}
            </>
          ) : (
            <div className="muted">Chưa có thông tin ngân hàng của {receiver.name}. Thêm ở tab “Loại & thành viên” để tạo VietQR.</div>
          )}
        </div>
      )}

      {rows.length === 0 ? <p className="muted">{empty ? 'Không có khoản nợ nào.' : 'Bấm vào một người hoặc mũi tên để xem chi tiết.'}</p> : (
        <table><thead><tr><th>Ngày</th><th>Nợ</th><th className="n">Số tiền</th></tr></thead>
          <tbody>{rows.map((e, i) => (
            <tr key={e.txId + e.from + i}>
              <td>{e.date || 'Bù trừ'}<div className="muted">{notes[e.txId]}</div></td>
              <td>{name(e.from)} → {name(e.to)}</td>
              <td className="n">{formatVnd(e.amount)}{e.original !== e.amount && <div className="muted">gốc {formatVnd(e.original)}</div>}</td>
            </tr>))}</tbody></table>)}

      {nettingInfo && (nettingInfo.savedAmount > 0 || nettingInfo.cycles.length > 0) && (
        <div className="card" style={{ marginTop: 12 }}>
          <button type="button" className="bal btn" style={{ padding: 0, border: 0, background: 'transparent', minHeight: 0 }} onClick={() => setShowNet(!showNet)} aria-expanded={showNet}>
            <span><b>Giải thích bù trừ</b> (giảm {formatVnd(nettingInfo.savedAmount)})</span>
            <span>{showNet ? '▾' : '▸'}</span>
          </button>
          {showNet && (
            <div style={{ marginTop: 8, fontSize: 13 }}>
              <div className="muted">Trước bù trừ: {formatVnd(nettingInfo.rawTotal)} ({nettingInfo.rawArrows.length} lượt) → Sau bù trừ: {formatVnd(nettingInfo.netTotal)} ({nettingInfo.netArrows.length} lượt)</div>
              {nettingInfo.cycles.length > 0 && (
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {nettingInfo.cycles.map((c, idx) => (
                    <li key={idx}>{c.path.map(name).join(' → ')}: triệt tiêu {formatVnd(c.amount)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
