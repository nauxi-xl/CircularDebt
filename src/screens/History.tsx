import { useEffect, useState } from 'react'
import { deleteTx } from '../api'
import { formatVnd } from '../lib/money'
import type { Tx } from '../types'
import type { ScreenProps } from './props'

const KIND = { expense: 'Chi chung', loan: 'Cho mượn', repayment: 'Trả nợ' }

export default function History({ secret, data, reload, onEdit }: ScreenProps & { onEdit: (t: Tx) => void }) {
  const [del, setDel] = useState<Tx | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!del) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && setDel(null)
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [del])
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? '?'
  const catName = (id: string | null) => data.categories.find((c) => c.id === id)?.name
  const txs = [...data.transactions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  if (!txs.length) return <p className="empty">Chưa có giao dịch nào.</p>
  return (
    <>
      {err && <div className="err" role="alert">{err}</div>}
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
      {del && (
        <div className="overlay" role="dialog" aria-modal="true"><div className="dialog">
          <p>Xóa giao dịch {formatVnd(del.amount)} này? Không hoàn tác được.</p>
          <div className="row"><button className="btn" onClick={() => setDel(null)}>Hủy</button>
            <button className="btn danger" onClick={async () => { try { await deleteTx(secret, del.id); setDel(null); await reload() } catch (e) { setErr((e as Error).message); setDel(null) } }}>Xóa</button></div>
        </div></div>
      )}
    </>
  )
}
