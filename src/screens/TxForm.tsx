import { useEffect, useState } from 'react'
import { addCategory, saveTx } from '../api'
import { formatVnd, parseVnd } from '../lib/money'
import { splitEqual } from '../lib/split'
import type { Share, Tx, TxKind } from '../types'
import type { ScreenProps } from './props'

const KINDS: [TxKind, string][] = [['expense', 'Chi chung'], ['loan', 'Cho mượn'], ['repayment', 'Trả nợ']]
const today = () => new Date().toLocaleDateString('sv')

export default function TxForm({ secret, data, reload, tx, onDone }: ScreenProps & { tx?: Tx; onDone: () => void }) {
  const ids = data.members.map((m) => m.id)
  const [kind, setKind] = useState<TxKind>(tx?.kind ?? 'expense')
  const [payer, setPayer] = useState(tx?.payerId ?? ids[0] ?? '')
  const [other, setOther] = useState(tx && tx.kind !== 'expense' ? tx.shares[0]?.memberId ?? '' : '')
  const [amount, setAmount] = useState(tx ? String(tx.amount) : '')
  const [date, setDate] = useState(tx?.date ?? today())
  const [note, setNote] = useState(tx?.note ?? '')
  const [cat, setCat] = useState(tx?.categoryId ?? '')
  const [newCat, setNewCat] = useState('')
  const [newParent, setNewParent] = useState('')
  const [part, setPart] = useState<string[]>(tx && tx.kind === 'expense' ? tx.shares.map((s) => s.memberId) : ids)
  const [custom, setCustom] = useState(!!tx && tx.kind === 'expense' && new Set(tx.shares.map((s) => s.amount)).size > 1)
  const [amts, setAmts] = useState<Record<string, string>>(Object.fromEntries((tx?.shares ?? []).map((s) => [s.memberId, String(s.amount)])))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  // Hide a stale error as soon as the user edits any field.
  useEffect(() => setErr(''), [kind, payer, other, amount, date, cat, newCat, part, custom, amts])

  const total = parseVnd(amount)
  const parents = data.categories.filter((c) => !c.parentId)
  const customSum = part.reduce((s, id) => s + (parseVnd(amts[id] ?? '') ?? 0), 0)
  const diff = total === null ? null : total - customSum

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setErr('')
    if (total === null) return setErr('Số tiền không hợp lệ. Nhập số nguyên dương, ví dụ 150.000.')
    if (!payer) return setErr('Chọn người trả tiền.')
    let shares: Share[]
    if (kind === 'expense') {
      if (part.length === 0) return setErr('Chọn ít nhất một người tham gia.')
      if (custom) {
        shares = part.map((memberId) => ({ memberId, amount: parseVnd(amts[memberId] ?? '') ?? 0 })).filter((s) => s.amount > 0)
        if (shares.length === 0) return setErr('Nhập số tiền cho ít nhất một người.')
        if (diff !== 0) return setErr(`Tổng các phần lệch ${formatVnd(Math.abs(diff!))} so với số tiền.`)
      } else shares = splitEqual(total, part, payer)
    } else {
      if (!other) return setErr(kind === 'loan' ? 'Chọn người mượn.' : 'Chọn người nhận.')
      if (other === payer) return setErr('Hai người phải khác nhau.')
      shares = [{ memberId: other, amount: total }]
    }
    setBusy(true)
    try {
      let categoryId = kind === 'expense' && cat ? cat : null
      if (kind === 'expense' && newCat.trim()) {
        categoryId = await addCategory(secret, newCat, newParent || null)
        setCat(categoryId); setNewCat('') // a retry after a failed save must not create it again
      }
      await saveTx(secret, { id: tx?.id, kind, payerId: payer, amount: total, categoryId, note, date, shares })
      await reload()
      onDone()
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  if (data.members.length < 2) return <p className="empty">Cần ít nhất 2 thành viên. Thêm ở tab “Loại & thành viên”.</p>
  const sel = (id: string, v: string, set: (s: string) => void, label: string, skip?: string) => (
    <div className="field"><label htmlFor={id}>{label}</label>
      <select id={id} value={v} onChange={(e) => set(e.target.value)}><option value="">Chọn…</option>
        {data.members.filter((m) => m.id !== skip).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
  )
  return (
    <form onSubmit={submit} style={{ maxWidth: 520 }}>
      <div className="seg" style={{ marginBottom: 12 }}>
        {KINDS.map(([k, l]) => <button type="button" key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>)}
      </div>
      <div className="field"><label htmlFor="amt">Số tiền (VNĐ)</label>
        <input id="amt" inputMode="numeric" autoFocus placeholder="150.000" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
      {sel('payer', payer, setPayer, kind === 'loan' ? 'Người cho mượn (trả tiền)' : kind === 'repayment' ? 'Người trả nợ' : 'Người trả tiền')}
      {kind !== 'expense' && sel('other', other, setOther, kind === 'loan' ? 'Người mượn' : 'Người nhận lại', payer)}
      {kind === 'expense' && (
        <>
          <div className="field"><label htmlFor="cat">Loại chi (không bắt buộc)</label>
            <select id="cat" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Chưa phân loại</option>
              {parents.map((p) => <optgroup key={p.id} label={p.name}><option value={p.id}>{p.name}</option>
                {data.categories.filter((c) => c.parentId === p.id).map((c) => <option key={c.id} value={c.id}>{p.name} › {c.name}</option>)}</optgroup>)}
            </select>
            <div className="row"><input style={{ flex: 1, minWidth: 120 }} aria-label="Loại mới" placeholder="Hoặc gõ loại mới" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
              <select aria-label="Loại cha của loại mới" style={{ width: 'auto' }} value={newParent} onChange={(e) => setNewParent(e.target.value)}>
                <option value="">Không có loại cha</option>{parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          </div>
          <div className="field"><label>Ai tham gia</label>
            <div className="row">{data.members.map((m) => (
              <label key={m.id} className="toggle"><input type="checkbox" checked={part.includes(m.id)}
                onChange={(e) => setPart(e.target.checked ? [...part, m.id] : part.filter((x) => x !== m.id))} />{m.name}</label>))}</div></div>
          <div className="seg" style={{ marginBottom: 12 }}>
            <button type="button" className={!custom ? 'on' : ''} onClick={() => setCustom(false)}>Chia đều</button>
            <button type="button" className={custom ? 'on' : ''} onClick={() => setCustom(true)}>Nhập từng người</button></div>
          {custom && (
            <div className="field">{part.map((id) => (
              <div className="row" key={id} style={{ marginBottom: 6 }}>
                <span style={{ width: 90 }}>{data.members.find((m) => m.id === id)?.name}</span>
                <input inputMode="numeric" aria-label={'Phần của ' + data.members.find((m) => m.id === id)?.name} value={amts[id] ?? ''} onChange={(e) => setAmts({ ...amts, [id]: e.target.value })} style={{ flex: 1 }} />
              </div>))}
              <div className={diff === 0 ? 'pos' : 'err'}>{diff === null ? 'Nhập số tiền ở trên' : diff === 0 ? 'Đã khớp' : `Còn lệch ${formatVnd(Math.abs(diff))}`}</div></div>
          )}
        </>
      )}
      <div className="grid2">
        <div className="field"><label htmlFor="dt">Ngày</label><input id="dt" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="field"><label htmlFor="nt">Ghi chú</label><input id="nt" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      </div>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="row"><button className="btn primary" disabled={busy}>{tx ? 'Lưu thay đổi' : 'Lưu'}</button>
        {tx && <button type="button" className="btn" onClick={onDone}>Hủy</button>}</div>
    </form>
  )
}
