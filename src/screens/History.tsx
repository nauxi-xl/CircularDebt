import { useEffect, useMemo, useState } from 'react'
import { deleteTx, purgeTx, restoreTx } from '../api'
import TxFilterBar from '../components/TxFilterBar'
import { EMPTY_FILTER, filterTxs, type TxFilter } from '../lib/filter'
import { formatVnd } from '../lib/money'
import type { Tx } from '../types'
import type { ScreenProps } from './props'

const KIND = { expense: 'Chi chung', loan: 'Cho mượn', repayment: 'Trả nợ' }

export default function History({ secret, data, reload, onEdit }: ScreenProps & { onEdit: (t: Tx) => void }) {
  const [del, setDel] = useState<Tx | null>(null)
  const [purge, setPurge] = useState<Tx | null>(null)
  const [undoTx, setUndoTx] = useState<Tx | null>(null)
  const [showTrash, setShowTrash] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState<TxFilter>(EMPTY_FILTER)

  useEffect(() => {
    if (!del && !purge) return
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) { setDel(null); setPurge(null) }
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [del, purge, busy])

  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? '?'
  const catName = (id: string | null) => data.categories.find((c) => c.id === id)?.name
  const months = useMemo(() => [...new Set(data.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse(), [data.transactions])
  const txs = useMemo(() => [...filterTxs(data.transactions, filter)].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [data.transactions, filter])
  const trash = data.deletedTransactions ?? []

  async function runAction(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true); setErr('')
    try { await fn(); await reload() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <>
      <TxFilterBar months={months} value={filter} onChange={setFilter} />
      {err && <div className="err" role="alert">{err}</div>}
      {undoTx && (
        <div className="note row" style={{ justifyContent: 'space-between' }}>
          <span>Đã chuyển giao dịch {formatVnd(undoTx.amount)} vào thùng rác.</span>
          <button type="button" className="btn" disabled={busy} onClick={() => runAction(async () => { await restoreTx(secret, undoTx.id); setUndoTx(null) })}>Hoàn tác</button>
        </div>
      )}
      {!txs.length ? <p className="empty">{data.transactions.length ? 'Không có giao dịch khớp bộ lọc.' : 'Chưa có giao dịch nào.'}</p> : (
        <div className="list">{txs.map((t) => (
          <div key={t.id}>
            <div>
              <div><b>{KIND[t.kind]}</b> · {t.kind === 'expense' ? `${name(t.payerId)} trả ${formatVnd(t.amount)}` : t.kind === 'loan' ? `${name(t.payerId)} cho ${name(t.shares[0]?.memberId)} mượn ${formatVnd(t.amount)}` : `${name(t.payerId)} trả nợ ${name(t.shares[0]?.memberId)} ${formatVnd(t.amount)}`}</div>
              <div className="muted">{t.date}{catName(t.categoryId) ? ' · ' + catName(t.categoryId) : ''}{t.note ? ' · ' + t.note : ''}</div>
              <div className="muted">{t.shares.map((s) => `${name(s.memberId)} ${formatVnd(s.amount)}`).join(', ')}</div>
            </div>
            <div className="row"><button className="btn" onClick={() => onEdit(t)}>Sửa</button><button className="btn danger" onClick={() => setDel(t)}>Xóa</button></div>
          </div>))}
        </div>
      )}

      {trash.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <button type="button" className="btn" onClick={() => setShowTrash(!showTrash)}>
            {showTrash ? '▾' : '▸'} Thùng rác ({trash.length})
          </button>
          {showTrash && (
            <div className="list" style={{ marginTop: 8 }}>{trash.map((t) => (
              <div key={t.id}>
                <div>
                  <div><b>{KIND[t.kind]}</b> · {formatVnd(t.amount)}</div>
                  <div className="muted">{t.date}{t.note ? ' · ' + t.note : ''}</div>
                </div>
                <div className="row">
                  <button type="button" className="btn" disabled={busy} onClick={() => runAction(async () => { await restoreTx(secret, t.id); if (undoTx?.id === t.id) setUndoTx(null) })}>Khôi phục</button>
                  <button type="button" className="btn danger" disabled={busy} onClick={() => setPurge(t)}>Xóa hẳn</button>
                </div>
              </div>
            ))}</div>
          )}
        </div>
      )}

      {del && (
        <div className="overlay" role="dialog" aria-modal="true"><div className="dialog">
          <p>Chuyển giao dịch {formatVnd(del.amount)} vào thùng rác? Bạn có thể khôi phục trong 30 ngày.</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" disabled={busy} onClick={() => setDel(null)}>Hủy</button>
            <button type="button" className="btn danger" disabled={busy} onClick={() => runAction(async () => { const target = del; await deleteTx(secret, target.id); setDel(null); setUndoTx(target) })}>{busy ? 'Đang xóa…' : 'Xóa'}</button>
          </div>
        </div></div>
      )}

      {purge && (
        <div className="overlay" role="dialog" aria-modal="true"><div className="dialog">
          <p>Xóa vĩnh viễn giao dịch {formatVnd(purge.amount)}? Không hoàn tác được.</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" disabled={busy} onClick={() => setPurge(null)}>Hủy</button>
            <button type="button" className="btn danger" disabled={busy} onClick={() => runAction(async () => { await purgeTx(secret, purge.id); setPurge(null) })}>{busy ? 'Đang xóa…' : 'Xóa hẳn'}</button>
          </div>
        </div></div>
      )}
    </>
  )
}
