import { useMemo, useState } from 'react'
import DebtDetail from '../components/DebtDetail'
import DebtGraph, { defaultPositions } from '../components/DebtGraph'
import { balances, computeArrows } from '../lib/debts'
import { formatVnd } from '../lib/money'
import type { Arrow } from '../types'
import type { ScreenProps } from './props'

const load = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T } catch { return d } }

export default function Overview({ secret, data }: ScreenProps) {
  const key = (s: string) => `cd:${secret}:${s}`
  const [detail, setDetail] = useState(() => load(key('detail'), false))
  const [netting, setNetting] = useState(() => load(key('netting'), true))
  const [saved, setSaved] = useState(() => load<Record<string, { x: number; y: number }>>(key('pos'), {}))
  const [selected, setSelected] = useState<string | null>(null)
  const [arrow, setArrow] = useState<Arrow | null>(null)

  const arrows = useMemo(() => computeArrows(data.transactions, { detail, netting }), [data.transactions, detail, netting])
  const bal = useMemo(() => balances(data.transactions), [data.transactions])
  const positions = { ...defaultPositions(data.members), ...saved }
  const notes = Object.fromEntries(data.transactions.map((t) => [t.id, t.note]))
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? '?'
  const set = <T,>(k: string, v: T, f: (v: T) => void) => { f(v); try { localStorage.setItem(key(k), JSON.stringify(v)) } catch { /* storage blocked */ } }

  if (data.members.length === 0) return <p className="empty">Chưa có thành viên. Thêm ở tab “Loại & thành viên”.</p>

  const shownArrows = arrow ? [arrow] : selected ? arrows.filter((a) => a.from === selected || a.to === selected) : []
  const title = arrow ? `${name(arrow.from)} nợ ${name(arrow.to)}` : selected ? `Các khoản của ${name(selected)}` : 'Chi tiết'
  return (
    <div className="ov">
      <section>
        <div className="row" style={{ marginBottom: 8, justifyContent: 'space-between' }}>
          <label className="toggle"><input type="checkbox" checked={detail} onChange={(e) => set('detail', e.target.checked, setDetail)} />Chi tiết mũi tên</label>
          <label className="toggle"><input type="checkbox" checked={netting} onChange={(e) => set('netting', e.target.checked, setNetting)} />Bù trừ</label>
        </div>
        {arrows.length === 0 ? <p className="empty">Chưa ai nợ ai.</p> : (
          <DebtGraph members={data.members} arrows={arrows} selected={selected} positions={positions}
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
        <DebtDetail members={data.members} arrows={shownArrows} title={title} empty={!!(arrow || selected)} notes={notes} />
      </section>
    </div>
  )
}
