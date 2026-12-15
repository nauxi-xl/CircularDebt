import { useState } from 'react'
import { useGroup } from '../useGroup'
import type { Arrow, Tx } from '../types'
import Overview from './Overview'
import TxForm, { type TxPrefill } from './TxForm'
import History from './History'
import Stats from './Stats'
import Manage from './Manage'
import ThemeToggle from '../ThemeToggle'

const TABS = ['Tổng quan', 'Thêm', 'Lịch sử', 'Thống kê', 'Loại & thành viên'] as const
type Tab = (typeof TABS)[number]

export default function GroupPage({ secret }: { secret: string }) {
  const { data, notFound, loading, failed, reload } = useGroup(secret)
  const [tab, setTab] = useState<Tab>('Tổng quan')
  const [editing, setEditing] = useState<Tx | null>(null)
  const [prefill, setPrefill] = useState<TxPrefill | undefined>(undefined)
  const [copied, setCopied] = useState(false)
  const isNew = (() => { try { return sessionStorage.getItem('cd:new:' + secret) } catch { return null } })()

  if (loading && !data) return <p className="empty">Đang tải…</p>
  if (failed && !data) return <div className="empty"><p>Không tải được dữ liệu.</p><button className="btn" onClick={reload}>Thử lại</button></div>
  if (notFound || !data) return <div className="empty"><p>Không tìm thấy nhóm</p><a href="#/">Về trang chủ</a></div>

  const common = { secret, data, reload }
  return (
    <>
      <div className="top">
        <div><h1>{data.name}</h1><div className="muted">{data.members.length} thành viên</div></div>
        <div className="row">
          <ThemeToggle />
          <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { alert('Không chép được. Hãy chép link từ thanh địa chỉ.') } }}>
            {copied ? 'Đã chép' : 'Chép link'}
          </button>
        </div>
      </div>
      {failed && <button className="note" style={{ width: '100%', border: 0, textAlign: 'left' }} onClick={reload}>Không cập nhật được dữ liệu. Bấm để thử lại.</button>}
      {isNew && <div className="note">Lưu link này lại. Ai có link đều xem và sửa được nhóm.</div>}
      <div className="tabs" role="tablist">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={'tab' + (tab === t ? ' on' : '')} onClick={() => { setTab(t); setEditing(null); setPrefill(undefined) }}>{t}</button>)}
      </div>
      {tab === 'Tổng quan' && <Overview {...common} onStartPartialRepay={(a: Arrow) => { setPrefill({ kind: 'repayment', payerId: a.from, otherId: a.to, amount: a.amount, note: 'Trả nợ' }); setTab('Thêm') }} />}
      {tab === 'Thêm' && <TxForm {...common} prefill={prefill} onDone={() => { setPrefill(undefined); setTab('Lịch sử') }} />}
      {tab === 'Lịch sử' && (editing
        ? <TxForm {...common} tx={editing} onDone={() => setEditing(null)} />
        : <History {...common} onEdit={(t) => setEditing(t)} />)}
      {tab === 'Thống kê' && <Stats {...common} />}
      {tab === 'Loại & thành viên' && <Manage {...common} />}
      {tab !== 'Thêm' && <button className="btn primary fab" onClick={() => { setPrefill(undefined); setTab('Thêm') }}>+ Thêm</button>}
    </>
  )
}
