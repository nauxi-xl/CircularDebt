import { useEffect, useMemo, useState } from 'react'
import { saveTx } from '../api'
import DebtDetail from '../components/DebtDetail'
import DebtGraph, { DEFAULT_VIEW, defaultPositions, type GraphView } from '../components/DebtGraph'
import TxFilterBar from '../components/TxFilterBar'
import { balances, computeArrows, explainNetting } from '../lib/debts'
import { EMPTY_FILTER, filterTxs, type TxFilter } from '../lib/filter'
import { formatVnd } from '../lib/money'
import type { Arrow } from '../types'
import type { ScreenProps } from './props'

const load = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T } catch { return d } }
const today = () => new Date().toLocaleDateString('sv')

export default function Overview({ secret, data, reload, onStartPartialRepay }: ScreenProps & { onStartPartialRepay: (a: Arrow) => void }) {
  const key = (s: string) => `cd:${secret}:${s}`
  const [detail, setDetail] = useState(() => load(key('detail'), false))
  const [netting, setNetting] = useState(() => load(key('netting'), true))
  const [saved, setSaved] = useState(() => load<Record<string, { x: number; y: number }>>(key('pos'), {}))
  const [view, setView] = useState<GraphView>(DEFAULT_VIEW)
  const [filter, setFilter] = useState<TxFilter>(EMPTY_FILTER)
  const [selected, setSelected] = useState<string | null>(null)
  const [arrow, setArrow] = useState<Arrow | null>(null)
  const [settling, setSettling] = useState<Arrow | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!settling) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && !busy && setSettling(null)
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [settling, busy])

  const months = useMemo(() => [...new Set(data.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse(), [data.transactions])
  const filteredTxs = useMemo(() => filterTxs(data.transactions, filter), [data.transactions, filter])
  const arrows = useMemo(() => computeArrows(filteredTxs, { detail, netting }), [filteredTxs, detail, netting])
  const nettingInfo = useMemo(() => (netting ? explainNetting(filteredTxs) : null), [filteredTxs, netting])
  const bal = useMemo(() => balances(filteredTxs), [filteredTxs])
  const positions = { ...defaultPositions(data.members), ...saved }
  const notes = Object.fromEntries(filteredTxs.map((t) => [t.id, t.note]))
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? '?'
  const set = <T,>(k: string, v: T, f: (v: T) => void) => { f(v); try { localStorage.setItem(key(k), JSON.stringify(v)) } catch { /* storage blocked */ } }

  if (data.members.length === 0) return <p className="empty">Chưa có thành viên. Thêm ở tab “Loại & thành viên”.</p>

  async function confirmSettle() {
    if (!settling || busy) return
    setBusy(true); setErr('')
    try {
      await saveTx(secret, {
        kind: 'repayment',
        payerId: settling.from,
        amount: settling.amount,
        categoryId: null,
        note: 'Trả nợ',
        date: today(),
        shares: [{ memberId: settling.to, amount: settling.amount }],
      })
      setSettling(null)
      setArrow(null)
      setSelected(null)
      await reload()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function zoomBy(factor: number) {
    const next = Math.min(2.5, Math.max(0.5, view.scale * factor))
    if (next === view.scale) return
    const vw = 400 / view.scale, vh = 400 / view.scale
    const nw = 400 / next, nh = 400 / next
    setView({ x: view.x + (vw - nw) / 2, y: view.y + (vh - nh) / 2, scale: next })
  }

  const shownArrows = arrow ? [arrow] : selected ? arrows.filter((a) => a.from === selected || a.to === selected) : []
  const title = arrow ? `${name(arrow.from)} nợ ${name(arrow.to)}` : selected ? `Các khoản của ${name(selected)}` : 'Chi tiết'
  return (
    <>
      <TxFilterBar months={months} value={filter} onChange={(f) => { setFilter(f); setArrow(null) }} />
      <div className="ov">
        <section>
          <div className="row" style={{ marginBottom: 8, justifyContent: 'space-between' }}>
            <div className="row">
              <label className="toggle"><input type="checkbox" checked={detail} onChange={(e) => set('detail', e.target.checked, setDetail)} />Chi tiết mũi tên</label>
              <label className="toggle"><input type="checkbox" checked={netting} onChange={(e) => set('netting', e.target.checked, setNetting)} />Bù trừ</label>
            </div>
            <div className="row gtools">
              <button type="button" className="btn" aria-label="Phóng to" onClick={() => zoomBy(1.2)}>+</button>
              <button type="button" className="btn" aria-label="Thu nhỏ" onClick={() => zoomBy(1 / 1.2)}>−</button>
              <button type="button" className="btn" onClick={() => { set('pos', {}, setSaved); setView(DEFAULT_VIEW) }}>Sắp lại</button>
            </div>
          </div>
          {arrows.length === 0 ? <p className="empty">Chưa ai nợ ai.</p> : (
            <DebtGraph members={data.members} arrows={arrows} selected={selected} positions={positions}
              view={view} onViewChange={setView}
              onSelectMember={(id) => { setSelected(id); setArrow(null) }}
              onSelectArrow={(a) => { setArrow(a); setSelected(null) }}
              onMove={(id, p) => set('pos', { ...saved, [id]: p }, setSaved)} />)}
        </section>
        <section>
          <h2>Số dư</h2>
          <div className="grid2" style={{ marginBottom: 16 }}>{data.members.map((m) => {
            const v = bal[m.id] ?? 0
            return (
              <button key={m.id} className={'card bal' + (selected === m.id ? ' sel' : '')} onClick={() => { setSelected(selected === m.id ? null : m.id); setArrow(null) }}>
                <span>{m.name}</span><span className={v > 0 ? 'pos' : v < 0 ? 'neg' : 'muted'}>{v > 0 ? '+' : v < 0 ? '−' : ''}{formatVnd(Math.abs(v))}</span>
              </button>)
          })}</div>
          <DebtDetail members={data.members} arrows={shownArrows} selectedArrow={arrow} title={title} empty={!!(arrow || selected)} notes={notes}
            onSettle={(a) => { setErr(''); setSettling(a) }} nettingInfo={nettingInfo} />
        </section>
      </div>
      {settling && (
        <div className="overlay" role="dialog" aria-modal="true"><div className="dialog">
          <p>Xác nhận <b>{name(settling.from)}</b> đã trả <b>{name(settling.to)}</b> số tiền <b>{formatVnd(settling.amount)}</b>?</p>
          {err && <div className="err" role="alert">{err}</div>}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" disabled={busy} onClick={() => setSettling(null)}>Hủy</button>
            <button type="button" className="btn" disabled={busy} onClick={() => { const a = settling; setSettling(null); onStartPartialRepay(a) }}>Trả một phần</button>
            <button type="button" className="btn primary" disabled={busy} onClick={confirmSettle}>{busy ? 'Đang lưu…' : 'Xác nhận đã trả'}</button>
          </div>
        </div></div>
      )}
    </>
  )
}
