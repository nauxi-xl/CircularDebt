import { ChevronDown, ChevronRight, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import TxFilterBar from '../components/TxFilterBar'
import { EMPTY_FILTER, filterTxs, type TxFilter } from '../lib/filter'
import { formatVnd } from '../lib/money'
import { spendByCategory, spendByMember } from '../lib/stats'
import type { Tx } from '../types'
import type { ScreenProps } from './props'

const CAT_COLORS = ['#16a34a', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#0d9488', '#db2777', '#64748b']

export default function Stats({
  data,
  readOnly,
  onEditTx,
}: ScreenProps & { onEditTx: (t: Tx) => void }) {
  const [filter, setFilter] = useState<TxFilter>(EMPTY_FILTER)
  const [openCat, setOpenCat] = useState<string | null>(null)
  const [inspectCatId, setInspectCatId] = useState<string | null | undefined>(undefined)

  const months = useMemo(
    () => [...new Set(data.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse(),
    [data.transactions]
  )
  const txs = useMemo(() => filterTxs(data.transactions, filter), [data.transactions, filter])
  const expenseTxs = useMemo(() => txs.filter((t) => t.kind === 'expense'), [txs])
  const byMember = useMemo(() => spendByMember(txs), [txs])
  const cats = useMemo(() => spendByCategory(txs, data.categories), [txs, data.categories])

  const totalSpend = expenseTxs.reduce((s, t) => s + t.amount, 0)
  const perMemberAvg = data.members.length > 0 ? Math.round(totalSpend / data.members.length) : 0
  const maxCat = Math.max(1, ...cats.map((c) => c.total))
  const maxMember = Math.max(1, ...byMember.flatMap((r) => [r.paid, r.used]))
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? '?'

  const matchingCatTxs = useMemo(() => {
    if (inspectCatId === undefined) return []
    if (inspectCatId === null) return expenseTxs.filter((t) => !t.categoryId)
    const childIds = new Set(data.categories.filter((c) => c.parentId === inspectCatId).map((c) => c.id))
    return expenseTxs.filter((t) => t.categoryId === inspectCatId || (t.categoryId !== null && childIds.has(t.categoryId)))
  }, [expenseTxs, inspectCatId, data.categories])

  const inspectTitle = useMemo(() => {
    if (inspectCatId === undefined) return ''
    if (inspectCatId === null) return 'Chưa phân loại'
    return data.categories.find((c) => c.id === inspectCatId)?.name ?? 'Loại chi'
  }, [inspectCatId, data.categories])

  return (
    <div style={{ maxWidth: 720 }}>
      <TxFilterBar months={months} members={data.members} categories={data.categories} value={filter} onChange={setFilter} />

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Tổng chi chung</div>
          <div className="kpi-val">{formatVnd(totalSpend)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Bình quân / người</div>
          <div className="kpi-val">{formatVnd(perMemberAvg)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Số khoản chi</div>
          <div className="kpi-val">{expenseTxs.length}</div>
        </div>
      </div>

      <h2>Theo người (Đã trả vs Đã dùng)</h2>
      {byMember.length === 0 ? (
        <p className="empty">Chưa có chi tiêu trong bộ lọc.</p>
      ) : (
        <div className="table-wrap" style={{ marginBottom: 20 }}>
          <table>
          <thead>
            <tr>
              <th>Người</th>
              <th className="n">Đã trả</th>
              <th className="n">Đã dùng</th>
              <th className="n">Chênh lệch</th>
            </tr>
          </thead>
          <tbody>
            {byMember.map((r) => {
              const net = r.paid - r.used
              return (
                <tr key={r.memberId}>
                  <td>
                    <div>{name(r.memberId)}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4, maxWidth: 180 }}>
                      <div className="bar" style={{ width: `${(r.paid / maxMember) * 100}%`, height: 4 }} title="Đã trả" />
                      <div className="bar" style={{ width: `${(r.used / maxMember) * 100}%`, height: 4, background: 'var(--muted)' }} title="Đã dùng" />
                    </div>
                  </td>
                  <td className="n">{formatVnd(r.paid)}</td>
                  <td className="n">{formatVnd(r.used)}</td>
                  <td className={'n ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : 'muted')}>
                    {net > 0 ? '+' : net < 0 ? '−' : ''}{formatVnd(Math.abs(net))}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      )}

      <h2>Theo loại chi</h2>
      {cats.length === 0 ? (
        <p className="empty">Chưa có dữ liệu loại chi.</p>
      ) : (
        <>
          {totalSpend > 0 && (
            <div className="stacked-bar" aria-label="Tỷ trọng chi tiêu theo loại">
              {cats.map((c, idx) => (
                <div
                  key={String(c.id)}
                  style={{
                    width: `${(c.total / totalSpend) * 100}%`,
                    background: CAT_COLORS[idx % CAT_COLORS.length],
                  }}
                  title={`${c.name}: ${formatVnd(c.total)}`}
                />
              ))}
            </div>
          )}

          {cats.map((c, idx) => {
            const pct = totalSpend > 0 ? Math.round((c.total / totalSpend) * 100) : 0
            const color = CAT_COLORS[idx % CAT_COLORS.length]
            const isExpanded = openCat === c.id
            const isSelected = inspectCatId === c.id
            return (
              <div key={String(c.id)} className="card" style={{ marginBottom: 8, borderColor: isSelected ? 'var(--green)' : undefined }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <div className="row">
                    {c.children.length > 0 && (
                      <button
                        type="button"
                        className="btn sm icon-btn"
                        aria-expanded={isExpanded}
                        aria-label="Mở loại con"
                        onClick={() => setOpenCat(isExpanded ? null : c.id)}
                      >
                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn sm"
                      style={{ border: 0, background: 'transparent', padding: '2px 4px', fontWeight: 600 }}
                      onClick={() => setInspectCatId(isSelected ? undefined : c.id)}
                    >
                      <span style={{ width: 10, height: 10, borderRadius: 999, background: color, display: 'inline-block' }} />
                      {c.name}
                    </button>
                  </div>
                  <div className="row">
                    <span className="muted">{pct}%</span>
                    <b>{formatVnd(c.total)}</b>
                  </div>
                </div>
                <div className="bar" style={{ width: `${(c.total / maxCat) * 100}%`, background: color, marginTop: 6 }} />
                {isExpanded && c.children.map((k) => (
                  <div
                    key={k.id}
                    className="row"
                    style={{ justifyContent: 'space-between', paddingLeft: 20, marginTop: 6, fontSize: 13 }}
                  >
                    <button
                      type="button"
                      className="btn sm"
                      style={{ border: 0, background: 'transparent', padding: 0, minHeight: 24 }}
                      onClick={() => setInspectCatId(inspectCatId === k.id ? undefined : k.id)}
                    >
                      {k.name}
                    </button>
                    <span className="muted">{formatVnd(k.total)}</span>
                  </div>
                ))}
              </div>
            )
          })}
        </>
      )}

      {inspectCatId !== undefined && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>Giao dịch thuộc “{inspectTitle}” ({matchingCatTxs.length})</h3>
            <button type="button" className="btn sm" onClick={() => setInspectCatId(undefined)}>Đóng</button>
          </div>
          {matchingCatTxs.length === 0 ? (
            <p className="muted">Không có giao dịch nào.</p>
          ) : (
            <div className="list">
              {matchingCatTxs.map((t) => (
                <div key={t.id}>
                  <div>
                    <div><b>{name(t.payerId)}</b> trả <b>{formatVnd(t.amount)}</b></div>
                    <div className="muted">{t.date}{t.note ? ` · ${t.note}` : ''}</div>
                  </div>
                  {!readOnly && (
                    <button type="button" className="btn sm" onClick={() => onEditTx(t)}>
                      <Pencil size={14} />Sửa
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
