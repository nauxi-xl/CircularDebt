import { BarChart3, Copy, History as HistoryIcon, Home, Layers, Lock, PieChart, Plus, QrCode, Unlock, Users, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { setPinRequiredHandler, verifyGroupPin } from '../api'
import GroupQrModal from '../components/GroupQrModal'
import {
  clearSessionPin,
  loadMyMemberId,
  loadSessionPin,
  migrateGroupStorage,
  saveMyMemberId,
  saveSessionPin,
  upsertRecentGroup,
} from '../lib/storage'
import ThemeToggle from '../ThemeToggle'
import type { Arrow, Tx } from '../types'
import { useGroup } from '../useGroup'
import History from './History'
import Manage from './Manage'
import Overview from './Overview'
import Stats from './Stats'
import TxForm, { type TxPrefill } from './TxForm'

const ALL_TABS = ['Tổng quan', 'Thêm', 'Lịch sử', 'Thống kê', 'Loại & thành viên'] as const
const READONLY_TABS = ['Tổng quan', 'Lịch sử', 'Thống kê'] as const
type Tab = (typeof ALL_TABS)[number]

export default function GroupPage({ secret, readOnly }: { secret: string; readOnly: boolean }) {
  const { data, notFound, loading, failed, offline, cachedAt, reload } = useGroup(secret, readOnly)
  const [tab, setTab] = useState<Tab>('Tổng quan')
  const [editing, setEditing] = useState<Tx | null>(null)
  const [prefill, setPrefill] = useState<TxPrefill | undefined>(undefined)
  const [showQrModal, setShowQrModal] = useState(false)
  const [toast, setToast] = useState('')
  const [myId, setMyId] = useState<string | null>(() => loadMyMemberId(secret))

  const [pinUnlocked, setPinUnlocked] = useState(false)
  const [pinModalOpen, setPinModalOpen] = useState(false)
  const [pinInput, setPinInput] = useState('')
  const [pinErr, setPinErr] = useState('')
  const [pinBusy, setPinBusy] = useState(false)

  const isNew = (() => {
    try { return !readOnly ? sessionStorage.getItem('cd:new:' + secret) : null } catch { return null }
  })()

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2600)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    if (!data) return
    const canonicalCode = data.code ?? secret
    upsertRecentGroup({
      code: canonicalCode,
      name: data.name,
      readOnly: readOnly || !!data.readOnly,
    })
  }, [data, secret, readOnly])

  useEffect(() => {
    if (!data || readOnly || data.readOnly) {
      setPinUnlocked(false)
      return
    }
    if (!data.hasPin) {
      clearSessionPin(secret)
      setPinUnlocked(false)
      return
    }
    const existing = loadSessionPin(secret, data.pinVersion ?? 0)
    setPinUnlocked(!!existing)
  }, [data, secret, readOnly])

  useEffect(() => {
    setPinRequiredHandler((targetSecret, message) => {
      if (targetSecret !== secret) return
      setPinUnlocked(false)
      setPinInput('')
      setPinErr(message)
      setPinModalOpen(true)
    })
    return () => setPinRequiredHandler(null)
  }, [secret])

  if (loading && !data) return <p className="empty">Đang tải…</p>
  if (failed && !data) return <div className="empty"><p>Không tải được dữ liệu.</p><button className="btn" onClick={reload}>Thử lại</button></div>
  if (notFound || !data) return <div className="empty"><p>Không tìm thấy nhóm</p><a href="#/">Về trang chủ</a></div>

  const effectiveReadOnly = readOnly || !!data.readOnly || offline
  const tabs = effectiveReadOnly ? READONLY_TABS : ALL_TABS
  const myMember = data.members.find((m) => m.id === myId) ?? null
  const validMyId = myMember?.id ?? null

  const showToast = (msg: string) => setToast(msg)

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      showToast(label)
    } catch {
      alert('Không chép được. Hãy chép thủ công từ thanh địa chỉ.')
    }
  }

  function startEditTx(t: Tx) {
    if (effectiveReadOnly) return
    setEditing(t)
    setPrefill(undefined)
    setTab('Thêm')
  }

  function startDuplicateTx(t: Tx) {
    if (effectiveReadOnly) return
    setEditing(null)
    setPrefill({
      kind: t.kind,
      payerId: t.payerId,
      otherId: t.kind !== 'expense' ? t.shares[0]?.memberId : undefined,
      amount: t.amount,
      categoryId: t.categoryId,
      note: t.note,
      isNettingSettlement: t.isNettingSettlement,
      shares: t.shares,
      itemized: t.itemized,
    })
    setTab('Thêm')
  }

  async function submitUnlockPin(e: React.FormEvent) {
    e.preventDefault()
    if (pinBusy || !data) return
    const clean = pinInput.trim()
    if (!/^\d{4,6}$/.test(clean)) {
      setPinErr('Mã PIN gồm 4 đến 6 chữ số.')
      return
    }
    setPinBusy(true)
    setPinErr('')
    try {
      const ok = await verifyGroupPin(secret, clean)
      if (!ok) {
        setPinErr('Mã PIN không đúng.')
        return
      }
      saveSessionPin(secret, clean, data.pinVersion ?? 0)
      setPinUnlocked(true)
      setPinModalOpen(false)
      setPinInput('')
      showToast('Đã mở khóa chỉnh sửa trong phiên này.')
    } catch (error) {
      setPinErr((error as Error).message)
    } finally {
      setPinBusy(false)
    }
  }

  const common = {
    secret,
    data,
    reload,
    readOnly: effectiveReadOnly,
    myMemberId: validMyId,
    myMemberName: myMember?.name ?? null,
    onToast: showToast,
    onSecretRotated: (newSecret: string) => {
      migrateGroupStorage(secret, newSecret)
      location.hash = `#/g/${newSecret}`
    },
  }

  const tabIcon = (t: Tab) => {
    if (t === 'Tổng quan') return <PieChart size={16} strokeWidth={1.75} />
    if (t === 'Thêm') return <Plus size={16} strokeWidth={1.75} />
    if (t === 'Lịch sử') return <HistoryIcon size={16} strokeWidth={1.75} />
    if (t === 'Thống kê') return <BarChart3 size={16} strokeWidth={1.75} />
    return <Users size={16} strokeWidth={1.75} />
  }

  return (
    <>
      <div className="top">
        <div className="top-head">
          <div>
            <div className="top-title">
              <a href="#/" className="btn sm icon-btn" title="Về trang chủ" aria-label="Về trang chủ">
                <Home size={15} />
              </a>
              <h1>{data.name}</h1>
              {effectiveReadOnly && <span className="badge amber">Chỉ xem</span>}
              {!effectiveReadOnly && data.hasPin && (
                <span className={pinUnlocked ? 'badge green' : 'badge amber'}>
                  {pinUnlocked ? 'Đã mở PIN' : 'Khóa PIN'}
                </span>
              )}
            </div>
            <div className="muted">{data.members.length} thành viên</div>
          </div>
          <ThemeToggle />
        </div>

        <div className="top-actions">
          {data.members.length > 0 && (
            <select
              aria-label="Tôi là ai"
              className="me-select"
              value={validMyId ?? ''}
              onChange={(e) => {
                const next = e.target.value || null
                setMyId(next)
                saveMyMemberId(secret, next)
              }}
            >
              <option value="">Tôi là ai?</option>
              {data.members.map((m) => <option key={m.id} value={m.id}>Tôi là {m.name}</option>)}
            </select>
          )}
          {!effectiveReadOnly && data.hasPin && (
            pinUnlocked ? (
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  clearSessionPin(secret)
                  setPinUnlocked(false)
                  showToast('Đã khóa lại quyền chỉnh sửa.')
                }}
              >
                <Lock size={14} />Khóa lại
              </button>
            ) : (
              <button
                type="button"
                className="btn sm primary"
                onClick={() => { setPinErr(''); setPinInput(''); setPinModalOpen(true) }}
              >
                <Unlock size={14} />Mở khóa PIN
              </button>
            )
          )}
          <button type="button" className="btn sm" onClick={() => setShowQrModal(true)}>
            <QrCode size={15} />QR nhóm
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() => copyText(location.href, 'Đã chép link nhóm')}
          >
            <Copy size={15} />Chép link
          </button>
        </div>
      </div>

      {offline && (
        <div className="callout warn">
          <div className="callout-body">
            <b>Đang ngoại tuyến:</b> Chỉ xem dữ liệu đã lưu
            {cachedAt ? ` lúc ${new Date(cachedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : ''}. Mọi thao tác thêm/sửa sẽ mở lại khi có mạng.
          </div>
          <button type="button" className="btn sm" onClick={reload}>Thử lại</button>
        </div>
      )}
      {failed && !offline && (
        <button className="callout warn" style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={reload}>
          Không cập nhật được dữ liệu mới nhất. Bấm để thử lại.
        </button>
      )}
      {isNew && (
        <div className="callout info">
          <div className="callout-body">
            Lưu mã hoặc link này lại. Ai có link chỉnh sửa đều xem và sửa được nhóm; bạn có thể lấy link chỉ xem trong nút <b>QR nhóm</b>.
          </div>
        </div>
      )}

      {/* Desktop horizontal tabs */}
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={'tab' + (tab === t ? ' on' : '')}
            onClick={() => { setTab(t); setEditing(null); setPrefill(undefined) }}
          >
            {tabIcon(t)}{t}
          </button>
        ))}
      </div>

      {/* Active Screen */}
      {tab === 'Tổng quan' && (
        <Overview
          {...common}
          onEditTx={startEditTx}
          onStartPartialRepay={(a: Arrow) => {
            setPrefill({ kind: 'repayment', payerId: a.from, otherId: a.to, amount: a.amount, note: 'Trả nợ', isNettingSettlement: a.isIndirect })
            setEditing(null)
            setTab('Thêm')
          }}
        />
      )}
      {tab === 'Thêm' && !effectiveReadOnly && (
        <TxForm
          {...common}
          tx={editing ?? undefined}
          prefill={prefill}
          onDone={(stay) => {
            setPrefill(undefined)
            setEditing(null)
            if (!stay) setTab('Tổng quan')
          }}
        />
      )}
      {tab === 'Lịch sử' && (
        <History {...common} onEdit={startEditTx} onDuplicate={startDuplicateTx} />
      )}
      {tab === 'Thống kê' && <Stats {...common} onEditTx={startEditTx} />}
      {tab === 'Loại & thành viên' && !effectiveReadOnly && <Manage {...common} />}

      {/* Mobile Bottom Nav */}
      <nav className="bottom-nav" aria-label="Điều hướng chính">
        <button type="button" className={'bnav-item' + (tab === 'Tổng quan' ? ' on' : '')} onClick={() => { setTab('Tổng quan'); setEditing(null) }}>
          <PieChart size={18} />Tổng quan
        </button>
        <button type="button" className={'bnav-item' + (tab === 'Lịch sử' ? ' on' : '')} onClick={() => { setTab('Lịch sử'); setEditing(null) }}>
          <HistoryIcon size={18} />Lịch sử
        </button>
        {!effectiveReadOnly && (
          <button
            type="button"
            className="bnav-item bnav-add"
            onClick={() => { setPrefill(undefined); setEditing(null); setTab('Thêm') }}
          >
            <Plus size={18} />Thêm
          </button>
        )}
        <button type="button" className={'bnav-item' + (tab === 'Thống kê' ? ' on' : '')} onClick={() => { setTab('Thống kê'); setEditing(null) }}>
          <BarChart3 size={18} />Thống kê
        </button>
        {!effectiveReadOnly && (
          <button type="button" className={'bnav-item' + (tab === 'Loại & thành viên' ? ' on' : '')} onClick={() => { setTab('Loại & thành viên'); setEditing(null) }}>
            <Layers size={18} />Quản lý
          </button>
        )}
      </nav>

      {showQrModal && (
        <GroupQrModal
          groupName={data.name}
          editSecret={effectiveReadOnly ? undefined : (data.code ?? secret)}
          viewSecret={effectiveReadOnly ? (data.code ?? secret) : data.viewSecret}
          readOnly={effectiveReadOnly}
          onClose={() => setShowQrModal(false)}
          onCopy={(txt, lbl) => copyText(txt, lbl)}
        />
      )}

      {pinModalOpen && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => !pinBusy && setPinModalOpen(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <h2 style={{ margin: 0 }}>Nhập mã PIN chỉnh sửa</h2>
              <button type="button" className="btn sm icon-btn" onClick={() => setPinModalOpen(false)} aria-label="Đóng">
                <X size={16} />
              </button>
            </div>
            <p className="muted" style={{ marginTop: 0 }}>
              Nhóm <b>{data.name}</b> yêu cầu mã PIN (4–6 chữ số) để thêm, sửa, xóa hoặc đổi cài đặt.
            </p>
            <form onSubmit={submitUnlockPin}>
              <div className="field">
                <label htmlFor="unlock-pin">Mã PIN</label>
                <input
                  id="unlock-pin"
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  maxLength={6}
                  className="pin-input"
                  value={pinInput}
                  onChange={(e) => { setPinInput(e.target.value.replace(/\D/g, '')); setPinErr('') }}
                  placeholder="••••"
                />
              </div>
              {pinErr && <div className="err" role="alert">{pinErr}</div>}
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn" disabled={pinBusy} onClick={() => setPinModalOpen(false)}>Hủy</button>
                <button type="submit" className="btn primary" disabled={pinBusy || pinInput.length < 4}>
                  {pinBusy ? 'Đang kiểm tra…' : 'Mở khóa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">{toast}</div>
      )}
    </>
  )
}
