import { Download, Eye, EyeOff, Maximize2, Pencil, X } from 'lucide-react'
import { useState } from 'react'
import { formatVnd } from '../lib/money'
import { isValidQrDataUrl } from '../lib/qrImage'
import type { Arrow, Category, Member, Tx } from '../types'

interface Props {
  members: Member[]
  categories: Category[]
  transactions: Tx[]
  arrows: Arrow[]
  selectedMemberId: string | null
  selectedArrow: Arrow | null
  title: string
  empty: boolean
  readOnly?: boolean
  onSelectArrow?: (a: Arrow) => void
  onSettle?: (a: Arrow) => void
  onEditTx?: (tx: Tx) => void
}

const KIND_LABELS = {
  expense: 'Chi chung',
  loan: 'Cho mượn',
  repayment: 'Trả nợ',
} as const

export default function DebtDetail({
  members,
  categories,
  transactions,
  arrows,
  selectedMemberId,
  selectedArrow,
  title,
  empty,
  readOnly,
  onSelectArrow,
  onSettle,
  onEditTx,
}: Props) {
  const [showQr, setShowQr] = useState(true)
  const [lightbox, setLightbox] = useState(false)
  const [inspectTx, setInspectTx] = useState<Tx | null>(null)

  const member = (id: string) => members.find((m) => m.id === id)
  const name = (id: string) => member(id)?.name ?? '?'
  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? null
  const txById = (id: string) => transactions.find((t) => t.id === id) ?? null

  const receiver = selectedArrow ? member(selectedArrow.to) : undefined
  const qrUrl = selectedArrow && receiver && isValidQrDataUrl(receiver.qrImage) ? receiver.qrImage : null

  const personTotalPay = selectedMemberId
    ? arrows.filter((a) => a.from === selectedMemberId).reduce((s, a) => s + a.amount, 0)
    : 0
  const personTotalRecv = selectedMemberId
    ? arrows.filter((a) => a.to === selectedMemberId).reduce((s, a) => s + a.amount, 0)
    : 0

  const allPersonRows = selectedArrow
    ? []
    : arrows.flatMap((a) => a.entries).sort((x, y) => y.date.localeCompare(x.date) || y.createdAt.localeCompare(x.createdAt))

  function downloadQr() {
    if (!qrUrl || !receiver) return
    const a = document.createElement('a')
    a.href = qrUrl
    a.download = `qr-${receiver.name.replace(/\s+/g, '-').toLowerCase()}.webp`
    a.click()
  }

  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        {selectedArrow && onSettle && !readOnly && (
          <button type="button" className="btn sm primary" onClick={() => onSettle(selectedArrow)}>
            Đã trả
          </button>
        )}
      </div>

      {/* QR box for selected arrow */}
      {selectedArrow && receiver && (
        <div className="qr-box">
          {qrUrl ? (
            <>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b>Ảnh QR của {receiver.name}</b>
                <div className="row">
                  <button type="button" className="btn sm" onClick={() => setLightbox(true)} title="Phóng to QR">
                    <Maximize2 size={14} />Phóng to
                  </button>
                  <button type="button" className="btn sm" onClick={() => setShowQr(!showQr)}>
                    {showQr ? <><EyeOff size={14} />Ẩn</> : <><Eye size={14} />Hiện</>}
                  </button>
                </div>
              </div>
              {showQr && (
                <img
                  src={qrUrl}
                  alt={`QR ${receiver.name}`}
                  onClick={() => setLightbox(true)}
                  title="Bấm để phóng to"
                />
              )}
            </>
          ) : (
            <div className="muted">
              Chưa có ảnh QR của {receiver.name}. Tải ảnh lên ở tab “Loại & thành viên”.
            </div>
          )}
        </div>
      )}

      {/* Selected Arrow Exact Accounting Breakdown */}
      {selectedArrow ? (
        <>
          {selectedArrow.overpaymentAmount && selectedArrow.overpaymentAmount > 0 && (
            <div className="callout warn">
              <div className="callout-body">
                <b>Đảo chiều do trả dư:</b> {name(selectedArrow.to)} đã trả dư{' '}
                <b>{formatVnd(selectedArrow.overpaymentAmount)}</b> nên thành {name(selectedArrow.from)} nợ lại{' '}
                {name(selectedArrow.to)}.
              </div>
            </div>
          )}

          {selectedArrow.directEntries.length === 0 &&
          selectedArrow.counterEntries.length === 0 &&
          selectedArrow.adjustments.length === 0 ? (
            <p className="muted">Không có dòng chi tiết.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Khoản / Diễn giải</th>
                    <th className="n">Tác động</th>
                  </tr>
                </thead>
              <tbody>
                {selectedArrow.directEntries.map((e, i) => {
                  const cat = catName(e.categoryId)
                  const tx = txById(e.txId)
                  return (
                    <tr
                      key={`d-${e.txId}-${i}`}
                      className={tx ? 'clickable' : undefined}
                      onClick={() => tx && setInspectTx(tx)}
                    >
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          <span>{e.date}</span>
                          <span className="badge">{KIND_LABELS[e.kind]}</span>
                          {cat && <span className="badge blue">{cat}</span>}
                        </div>
                        <div className="muted">
                          {name(e.from)} → {name(e.to)}
                          {e.note ? ` · ${e.note}` : ''}
                        </div>
                      </td>
                      <td className="n pos">+{formatVnd(e.amount)}</td>
                    </tr>
                  )
                })}

                {selectedArrow.counterEntries.map((e, i) => {
                  const tx = txById(e.txId)
                  return (
                    <tr
                      key={`c-${e.txId}-${i}`}
                      className={tx ? 'clickable' : undefined}
                      onClick={() => tx && setInspectTx(tx)}
                    >
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          <span>{e.date}</span>
                          <span className={e.kind === 'repayment' ? 'badge green' : 'badge'}>
                            {e.isNettingSettlement ? 'Trả theo bù trừ' : KIND_LABELS[e.kind]}
                          </span>
                        </div>
                        <div className="muted">
                          {name(e.from)} → {name(e.to)} (ngược chiều)
                          {e.note ? ` · ${e.note}` : ''}
                        </div>
                      </td>
                      <td className="n neg">−{formatVnd(e.amount)}</td>
                    </tr>
                  )
                })}

                {selectedArrow.adjustments.map((adj, i) => {
                  const isPlus = adj.kind === 'bridge_in'
                  const label =
                    adj.kind === 'cycle'
                      ? `Triệt tiêu vòng ${adj.path.map(name).join(' → ')}`
                      : adj.kind === 'bridge_in'
                        ? `Nhận bắc cầu qua ${name(adj.via)}`
                        : `Chuyển bắc cầu qua ${name(adj.via)} → ${name(adj.to)}`
                  return (
                    <tr key={`adj-${i}`}>
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          <span className="badge amber">Bù trừ #{adj.stepIndex}</span>
                        </div>
                        <div className="muted">{label}</div>
                      </td>
                      <td className={isPlus ? 'n pos' : 'n neg'}>
                        {isPlus ? '+' : '−'}{formatVnd(adj.amount)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>Tổng cần trả ({name(selectedArrow.from)} → {name(selectedArrow.to)})</td>
                  <td className="n">{formatVnd(selectedArrow.amount)}</td>
                </tr>
              </tfoot>
            </table>
            </div>
          )}
        </>
      ) : selectedMemberId ? (
        <>
          <div className="card" style={{ marginBottom: 10 }}>
            <div className="row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
              <span>Phải trả: <b className="neg">{formatVnd(personTotalPay)}</b></span>
              <span>Được nhận: <b className="pos">{formatVnd(personTotalRecv)}</b></span>
            </div>
          </div>

          {arrows.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              {arrows.map((a, idx) => {
                const isOut = a.from === selectedMemberId
                return (
                  <div
                    key={`${a.from}-${a.to}-${idx}`}
                    className="card row"
                    style={{ justifyContent: 'space-between', marginBottom: 6 }}
                  >
                    <div>
                      <span className={isOut ? 'badge red' : 'badge green'} style={{ marginRight: 6 }}>
                        {isOut ? 'Phải trả' : 'Được nhận'}
                      </span>
                      <b>{name(a.from)} → {name(a.to)}</b>
                    </div>
                    <div className="row">
                      <b className={isOut ? 'neg' : 'pos'}>{formatVnd(a.amount)}</b>
                      {onSelectArrow && (
                        <button type="button" className="btn sm" onClick={() => onSelectArrow(a)}>
                          Chi tiết
                        </button>
                      )}
                      {isOut && onSettle && !readOnly && (
                        <button type="button" className="btn sm primary" onClick={() => onSettle(a)}>
                          Đã trả
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {allPersonRows.length === 0 ? (
            <p className="muted">Không có khoản nợ nào.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Chiều nợ</th>
                    <th className="n">Số tiền</th>
                  </tr>
                </thead>
              <tbody>
                {allPersonRows.map((e, i) => {
                  const tx = txById(e.txId)
                  return (
                    <tr
                      key={`${e.txId}-${e.from}-${i}`}
                      className={tx ? 'clickable' : undefined}
                      onClick={() => tx && setInspectTx(tx)}
                    >
                      <td>
                        {e.date}
                        <div className="muted">{e.note}</div>
                      </td>
                      <td>{name(e.from)} → {name(e.to)}</td>
                      <td className="n">{formatVnd(e.amount)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
          )}
        </>
      ) : (
        <p className="muted">{empty ? 'Không có khoản nợ nào.' : 'Bấm vào một người hoặc mũi tên trên đồ thị để xem chi tiết.'}</p>
      )}

      {/* Fullscreen QR Lightbox */}
      {lightbox && qrUrl && receiver && selectedArrow && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => setLightbox(false)}>
          <div className="dialog qr-lightbox" onClick={(e) => e.stopPropagation()}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>Chuyển cho {receiver.name}</h2>
              <button type="button" className="btn sm icon-btn" onClick={() => setLightbox(false)} aria-label="Đóng">
                <X size={16} />
              </button>
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 8 }}>{formatVnd(selectedArrow.amount)}</div>
            <img src={qrUrl} alt={`QR ${receiver.name}`} />
            <div className="row" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn" onClick={downloadQr}>
                <Download size={16} />Tải ảnh QR về máy
              </button>
              <button type="button" className="btn primary" onClick={() => setLightbox(false)}>Đóng</button>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Quick-Inspect Modal */}
      {inspectTx && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => setInspectTx(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
              <div className="row">
                <span className="badge">{KIND_LABELS[inspectTx.kind]}</span>
                {inspectTx.isNettingSettlement && <span className="badge green">Trả theo bù trừ</span>}
              </div>
              <button type="button" className="btn sm icon-btn" onClick={() => setInspectTx(null)} aria-label="Đóng">
                <X size={16} />
              </button>
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>{formatVnd(inspectTx.amount)}</div>
            <div className="muted" style={{ marginBottom: 12 }}>
              Ngày {inspectTx.date} · {name(inspectTx.payerId)} trả
              {catName(inspectTx.categoryId) ? ` · ${catName(inspectTx.categoryId)}` : ''}
            </div>
            {inspectTx.note && (
              <div className="card" style={{ marginBottom: 10, fontSize: 13 }}>
                <b>Ghi chú:</b> {inspectTx.note}
              </div>
            )}
            <div style={{ marginBottom: 12 }}>
              <div className="muted" style={{ marginBottom: 4 }}>Chi tiết chia:</div>
              {inspectTx.shares.map((s) => (
                <div key={s.memberId} className="row" style={{ justifyContent: 'space-between', fontSize: 13, padding: '3px 0' }}>
                  <span>{name(s.memberId)}</span>
                  <b>{formatVnd(s.amount)}</b>
                </div>
              ))}
            </div>
            {inspectTx.updatedByName && (
              <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
                Cập nhật gần nhất bởi {inspectTx.updatedByName}
              </div>
            )}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setInspectTx(null)}>Đóng</button>
              {!readOnly && onEditTx && (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    const target = inspectTx
                    setInspectTx(null)
                    onEditTx(target)
                  }}
                >
                  <Pencil size={15} />Sửa giao dịch
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
