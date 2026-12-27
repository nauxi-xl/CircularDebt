import { Copy, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { deleteTx, purgeTx, restoreTx } from '../api'
import TxFilterBar from '../components/TxFilterBar'
import { EMPTY_FILTER, filterTxs, type TxFilter } from '../lib/filter'
import { formatVnd } from '../lib/money'
import type { Tx } from '../types'
import type { ScreenProps } from './props'

const KIND = { expense: 'Chi chung', loan: 'Cho mượn', repayment: 'Trả nợ' }

export default function History({
  secret,
  data,
  reload,
  readOnly,
  onToast,
  onEdit,
  onDuplicate,
}: ScreenProps & { onEdit: (t: Tx) => void; onDuplicate: (t: Tx) => void }) {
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
  const txs = useMemo(
    () => [...filterTxs(data.transactions, filter)].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [data.transactions, filter]
  )
  const trash = readOnly ? [] : (data.deletedTransactions ?? [])

  async function runAction(fn: () => Promise<void>, toastMsg?: string) {
    if (busy || readOnly) return
    setBusy(true); setErr('')
    try {
      await fn()
      await reload()
      if (toastMsg) onToast(toastMsg)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <TxFilterBar months={months} members={data.members} categories={data.categories} value={filter} onChange={setFilter} />
      {err && <div className="err" role="alert">{err}</div>}

      {!readOnly && undoTx && (
        <div className="callout info">
          <div className="callout-body">Đã chuyển giao dịch {formatVnd(undoTx.amount)} vào thùng rác.</div>
          <button
            type="button"
            className="btn sm"
            disabled={busy}
            onClick={() => runAction(async () => { await restoreTx(secret, undoTx.id, data.viewSecret); setUndoTx(null) }, 'Đã khôi phục giao dịch.')}
          >
            <RotateCcw size={14} />Hoàn tác
          </button>
        </div>
      )}

      {!txs.length ? (
        <p className="empty">{data.transactions.length ? 'Không có giao dịch khớp bộ lọc.' : 'Chưa có giao dịch nào.'}</p>
      ) : (
        <div className="list">
          {txs.map((t) => (
            <div key={t.id}>
              <div style={{ minWidth: 0 }}>
                <div className="row" style={{ gap: 6, marginBottom: 2 }}>
                  <span className={t.kind === 'repayment' ? 'badge green' : t.kind === 'loan' ? 'badge amber' : 'badge'}>
                    {KIND[t.kind]}
                  </span>
                  {t.isNettingSettlement && <span className="badge blue">Trả theo bù trừ</span>}
                  {t.itemized && t.itemized.items.length > 0 && (
                    <span className="badge amber">Theo món ({t.itemized.items.length})</span>
                  )}
                  {catName(t.categoryId) && <span className="badge">{catName(t.categoryId)}</span>}
                </div>
                <div>
                  {t.kind === 'expense'
                    ? `${name(t.payerId)} trả ${formatVnd(t.amount)}`
                    : t.kind === 'loan'
                      ? `${name(t.payerId)} cho ${name(t.shares[0]?.memberId)} mượn ${formatVnd(t.amount)}`
                      : `${name(t.payerId)} trả nợ ${name(t.shares[0]?.memberId)} ${formatVnd(t.amount)}`}
                </div>
                <div className="muted">
                  {t.date}{t.note ? ` · ${t.note}` : ''}
                  {t.updatedByName ? ` · Cập nhật bởi ${t.updatedByName}` : ''}
                </div>
                <div className="muted">{t.shares.map((s) => `${name(s.memberId)} ${formatVnd(s.amount)}`).join(', ')}</div>
              </div>
              {!readOnly && (
                <div className="row">
                  <button className="btn sm" onClick={() => onDuplicate(t)} aria-label="Nhân bản">
                    <Copy size={14} />Nhân bản
                  </button>
                  <button className="btn sm" onClick={() => onEdit(t)} aria-label="Sửa"><Pencil size={14} />Sửa</button>
                  <button className="btn sm danger" onClick={() => setDel(t)} aria-label="Xóa"><Trash2 size={14} /></button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!readOnly && trash.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <button type="button" className="btn sm" onClick={() => setShowTrash(!showTrash)}>
            {showTrash ? '▾' : '▸'} Thùng rác ({trash.length})
          </button>
          {showTrash && (
            <div className="list" style={{ marginTop: 8 }}>
              {trash.map((t) => (
                <div key={t.id}>
                  <div>
                    <div><b>{KIND[t.kind]}</b> · {formatVnd(t.amount)}</div>
                    <div className="muted">{t.date}{t.note ? ' · ' + t.note : ''}</div>
                  </div>
                  <div className="row">
                    <button
                      type="button"
                      className="btn sm"
                      disabled={busy}
                      onClick={() => runAction(async () => { await restoreTx(secret, t.id, data.viewSecret); if (undoTx?.id === t.id) setUndoTx(null) }, 'Đã khôi phục.')}
                    >
                      Khôi phục
                    </button>
                    <button type="button" className="btn sm danger" disabled={busy} onClick={() => setPurge(t)}>
                      Xóa hẳn
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {del && !readOnly && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => !busy && setDel(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <p>Chuyển giao dịch {formatVnd(del.amount)} vào thùng rác? Bạn có thể khôi phục trong 30 ngày.</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" disabled={busy} onClick={() => setDel(null)}>Hủy</button>
              <button
                type="button"
                className="btn danger"
                disabled={busy}
                onClick={() => runAction(async () => { const target = del; await deleteTx(secret, target.id, data.viewSecret); setDel(null); setUndoTx(target) })}
              >
                {busy ? 'Đang xóa…' : 'Xóa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {purge && !readOnly && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => !busy && setPurge(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <p>Xóa vĩnh viễn giao dịch {formatVnd(purge.amount)}? Không hoàn tác được.</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" disabled={busy} onClick={() => setPurge(null)}>Hủy</button>
              <button
                type="button"
                className="btn danger"
                disabled={busy}
                onClick={() => runAction(async () => { await purgeTx(secret, purge.id, data.viewSecret); setPurge(null) }, 'Đã xóa vĩnh viễn.')}
              >
                {busy ? 'Đang xóa…' : 'Xóa hẳn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
