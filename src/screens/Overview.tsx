import { Copy, ImageDown, Maximize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { saveTx } from '../api'
import DebtDetail from '../components/DebtDetail'
import DebtGraph, { computeFitView, DEFAULT_VIEW, defaultPositions, type GraphView } from '../components/DebtGraph'
import NettingPanel from '../components/NettingPanel'
import TxFilterBar from '../components/TxFilterBar'
import VietQrCard from '../components/VietQrCard'
import { getInitials, memberColor } from '../lib/avatar'
import { analyzeDebts, type EdgeRef } from '../lib/debts'
import { EMPTY_FILTER, filterTxs, type TxFilter } from '../lib/filter'
import { formatVnd, parseVnd } from '../lib/money'
import { buildShareSummary } from '../lib/shareSummary'
import { loadGroupPref, saveGroupPref } from '../lib/storage'
import { downloadOrSharePng, renderSummaryPng } from '../lib/summaryPng'
import type { Arrow, DebtMode, Tx } from '../types'
import type { ScreenProps } from './props'

const today = () => new Date().toLocaleDateString('sv')

export default function Overview({
  secret,
  data,
  reload,
  readOnly,
  myMemberId,
  myMemberName,
  onToast,
  onEditTx,
  onStartPartialRepay,
}: ScreenProps & {
  onEditTx: (t: Tx) => void
  onStartPartialRepay: (a: Arrow) => void
}) {
  const [mode, setMode] = useState<DebtMode>(() => loadGroupPref<DebtMode>(secret, 'mode', 'minimal'))
  const [savedPos, setSavedPos] = useState<Record<string, { x: number; y: number }>>(() =>
    loadGroupPref(secret, 'pos', {})
  )
  const [view, setView] = useState<GraphView>(DEFAULT_VIEW)
  const [filter, setFilter] = useState<TxFilter>(EMPTY_FILTER)
  const [selected, setSelected] = useState<string | null>(null)
  const [arrow, setArrow] = useState<Arrow | null>(null)
  const [highlightedEdges, setHighlightedEdges] = useState<EdgeRef[] | null>(null)

  const [settling, setSettling] = useState<Arrow | null>(null)
  const [settleAmountStr, setSettleAmountStr] = useState('')
  const [allowOverpay, setAllowOverpay] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!settling) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && !busy && setSettling(null)
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [settling, busy])

  const months = useMemo(
    () => [...new Set(data.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse(),
    [data.transactions]
  )
  const filteredTxs = useMemo(() => filterTxs(data.transactions, filter), [data.transactions, filter])
  const analysis = useMemo(() => analyzeDebts(filteredTxs), [filteredTxs])

  const arrows =
    mode === 'raw' ? analysis.rawArrows : mode === 'pairwise' ? analysis.pairwiseArrows : analysis.minimalArrows
  const bal = analysis.balances
  const positions = { ...defaultPositions(data.members), ...savedPos }
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? '?'

  const hasNettingRepayments = useMemo(
    () => filteredTxs.some((t) => t.kind === 'repayment' && t.isNettingSettlement),
    [filteredTxs]
  )

  if (data.members.length === 0) {
    return <p className="empty">Chưa có thành viên. Thêm ở tab “Loại & thành viên”.</p>
  }

  function changeMode(next: DebtMode) {
    setMode(next)
    saveGroupPref(secret, 'mode', next)
    setArrow(null)
    setHighlightedEdges(null)
  }

  function openSettleDialog(a: Arrow) {
    setErr('')
    setSettling(a)
    setSettleAmountStr(String(a.amount))
    setAllowOverpay(false)
  }

  const parsedSettleAmt = parseVnd(settleAmountStr)
  const isOverpay = !!(settling && parsedSettleAmt !== null && parsedSettleAmt > settling.amount)

  async function confirmSettle() {
    if (!settling || busy || readOnly) return
    if (parsedSettleAmt === null) {
      setErr('Số tiền trả không hợp lệ.')
      return
    }
    if (isOverpay && !allowOverpay) {
      setErr('Vui lòng xác nhận trả dư hoặc cắt về đúng số nợ.')
      return
    }
    setBusy(true)
    setErr('')
    try {
      await saveTx(
        secret,
        {
          kind: 'repayment',
          payerId: settling.from,
          amount: parsedSettleAmt,
          categoryId: null,
          note: settling.isIndirect ? 'Trả nợ (theo bù trừ)' : 'Trả nợ',
          date: today(),
          isNettingSettlement: !!settling.isIndirect,
          updatedByName: myMemberName ?? undefined,
          shares: [{ memberId: settling.to, amount: parsedSettleAmt }],
        },
        data.viewSecret
      )
      setSettling(null)
      setArrow(null)
      setSelected(null)
      await reload()
      onToast('Đã ghi nhận khoản trả nợ.')
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function zoomBy(factor: number) {
    const next = Math.min(2.5, Math.max(0.5, view.scale * factor))
    if (next === view.scale) return
    const vw = 400 / view.scale
    const nw = 400 / next
    setView({ x: view.x + (vw - nw) / 2, y: view.y + (vw - nw) / 2, scale: next })
  }

  async function copySummary() {
    const text = buildShareSummary(data.name, mode, arrows, bal, data.members)
    try {
      await navigator.clipboard.writeText(text)
      onToast('Đã chép tin nhắn tổng kết để dán vào nhóm chat.')
    } catch {
      alert(text)
    }
  }

  async function exportSummaryImage() {
    try {
      const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
      const filterParts: string[] = []
      if (filter.month) filterParts.push(`Tháng ${filter.month}`)
      if (filter.memberId) filterParts.push(name(filter.memberId))
      const dataUrl = renderSummaryPng({
        groupName: data.name,
        mode,
        filterLabel: filterParts.join(' · ') || undefined,
        members: data.members,
        arrows,
        balances: bal,
        positions,
        theme,
      })
      const slug = (data.name || 'circulardebt').replace(/\s+/g, '-').toLowerCase()
      const res = await downloadOrSharePng(dataUrl, `${slug}-tong-ket.png`, `Tổng kết ${data.name}`)
      onToast(res === 'shared' ? 'Đã mở chia sẻ ảnh tổng kết.' : 'Đã tải ảnh PNG tổng kết.')
    } catch (e) {
      onToast((e as Error).message)
    }
  }

  const shownArrows = arrow
    ? [arrow]
    : selected
      ? arrows.filter((a) => a.from === selected || a.to === selected)
      : []

  const detailTitle = arrow
    ? `${name(arrow.from)} nợ ${name(arrow.to)}: ${formatVnd(arrow.amount)}`
    : selected
      ? `Các khoản của ${name(selected)}`
      : 'Chi tiết'

  const myBalance = myMemberId ? bal[myMemberId] ?? 0 : null

  return (
    <>
      {myMemberId && myBalance !== null && (
        <div className="callout info">
          <div className="callout-body">
            <b>Bạn ({name(myMemberId)}):</b>{' '}
            {myBalance > 0 ? (
              <span className="pos">đang được nhận +{formatVnd(myBalance)}</span>
            ) : myBalance < 0 ? (
              <span className="neg">cần trả {formatVnd(Math.abs(myBalance))}</span>
            ) : (
              <span>đã hết nợ với cả nhóm</span>
            )}
          </div>
          <button
            type="button"
            className="btn sm"
            onClick={() => { setSelected(myMemberId); setArrow(null) }}
          >
            Xem khoản của tôi
          </button>
        </div>
      )}

      <TxFilterBar
        months={months}
        members={data.members}
        categories={data.categories}
        value={filter}
        onChange={(f) => { setFilter(f); setArrow(null) }}
      />

      <div className="ov">
        <section>
          <div className="seg" style={{ marginBottom: 8 }} role="group" aria-label="Chế độ hiển thị nợ">
            <button type="button" title="Từng khoản gốc" className={mode === 'raw' ? 'on' : ''} onClick={() => changeMode('raw')}>
              Từng khoản
            </button>
            <button type="button" title="Bù trừ từng cặp (giữ nợ vòng)" className={mode === 'pairwise' ? 'on' : ''} onClick={() => changeMode('pairwise')}>
              Từng cặp
            </button>
            <button type="button" title="Tối giản toàn nhóm (bắc cầu)" className={mode === 'minimal' ? 'on' : ''} onClick={() => changeMode('minimal')}>
              Tối giản
            </button>
          </div>

          {mode === 'pairwise' && hasNettingRepayments && (
            <div className="callout warn" style={{ marginBottom: 8 }}>
              <div className="callout-body">
                Nhóm có khoản trả nợ theo chế độ <b>Tối giản</b> (trả bắc cầu qua người thứ ba), nên khi xem từng cặp riêng lẻ có thể thấy các cạnh đối ứng chưa triệt tiêu vòng.
              </div>
            </div>
          )}

          <div className="row" style={{ marginBottom: 8, justifyContent: 'space-between', gap: 6 }}>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="btn sm" aria-label="Phóng to" onClick={() => zoomBy(1.2)}>
                <ZoomIn size={14} />
              </button>
              <button type="button" className="btn sm" aria-label="Thu nhỏ" onClick={() => zoomBy(1 / 1.2)}>
                <ZoomOut size={14} />
              </button>
              <button type="button" className="btn sm" onClick={() => setView(computeFitView(data.members, positions))}>
                <Maximize2 size={14} />Vừa khung
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  setSavedPos({})
                  saveGroupPref(secret, 'pos', {})
                  setView(DEFAULT_VIEW)
                }}
              >
                <RotateCcw size={14} />Sắp lại
              </button>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="btn sm" onClick={exportSummaryImage}>
                <ImageDown size={14} />Xuất ảnh
              </button>
              <button type="button" className="btn sm" onClick={copySummary}>
                <Copy size={14} />Chép tổng kết
              </button>
            </div>
          </div>

          {arrows.length === 0 ? (
            <div className="card empty">Chưa ai nợ ai trong bộ lọc hiện tại.</div>
          ) : (
            <DebtGraph
              members={data.members}
              arrows={arrows}
              balances={bal}
              selected={selected}
              selectedArrow={arrow}
              highlightedEdges={highlightedEdges}
              positions={positions}
              view={view}
              onViewChange={setView}
              onSelectMember={(id) => { setSelected(id); setArrow(null) }}
              onSelectArrow={(a) => { setArrow(a); setSelected(null) }}
              onMove={(id, p) => {
                const next = { ...savedPos, [id]: p }
                setSavedPos(next)
                saveGroupPref(secret, 'pos', next)
              }}
            />
          )}
        </section>

        <section>
          <h2>Số dư</h2>
          <div className="grid2" style={{ marginBottom: 16 }}>
            {data.members.map((m) => {
              const v = bal[m.id] ?? 0
              const col = memberColor(m.id)
              return (
                <button
                  key={m.id}
                  className={'card bal' + (selected === m.id ? ' sel' : '')}
                  onClick={() => { setSelected(selected === m.id ? null : m.id); setArrow(null) }}
                >
                  <span className="bal-name">
                    <span className="avatar-dot" style={{ background: col.bg, color: col.fg }}>
                      {getInitials(m.name)}
                    </span>
                    <span>{m.name}</span>
                    {m.id === myMemberId && <span className="badge green">Bạn</span>}
                  </span>
                  <span className={v > 0 ? 'pos' : v < 0 ? 'neg' : 'muted'}>
                    {v > 0 ? '+' : v < 0 ? '−' : ''}{formatVnd(Math.abs(v))}
                  </span>
                </button>
              )
            })}
          </div>

          <DebtDetail
            groupName={data.name}
            members={data.members}
            categories={data.categories}
            transactions={filteredTxs}
            arrows={shownArrows}
            selectedMemberId={selected}
            selectedArrow={arrow}
            title={detailTitle}
            empty={!!(arrow || selected)}
            readOnly={readOnly}
            onSelectArrow={(a) => { setArrow(a); setSelected(null) }}
            onSettle={readOnly ? undefined : openSettleDialog}
            onEditTx={readOnly ? undefined : onEditTx}
          />

          <NettingPanel
            explanation={analysis.explanation}
            members={data.members}
            onHighlightEdges={setHighlightedEdges}
          />
        </section>
      </div>

      {settling && !readOnly && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => !busy && setSettling(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>Ghi nhận trả nợ</h2>
            <p style={{ marginTop: 4 }}>
              <b>{name(settling.from)}</b> trả cho <b>{name(settling.to)}</b> (đang nợ <b>{formatVnd(settling.amount)}</b>)
            </p>

            {settling.isIndirect && (
              <div className="callout info">
                <div className="callout-body">
                  Khoản này được tạo theo gợi ý <b>Tối giản toàn nhóm</b> (trả bắc cầu). Hệ thống sẽ gắn nhãn “Trả theo bù trừ” để mọi người dễ đối chiếu.
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="settle-amt">Số tiền thực trả (VNĐ)</label>
              <input
                id="settle-amt"
                inputMode="numeric"
                value={settleAmountStr}
                onChange={(e) => setSettleAmountStr(e.target.value)}
              />
              {parsedSettleAmt !== null && (
                <div className="muted">= {formatVnd(parsedSettleAmt)}</div>
              )}
            </div>

            {(() => {
              const recv = data.members.find((m) => m.id === settling.to)
              if (!recv) return null
              return (
                <VietQrCard
                  receiver={recv}
                  groupName={data.name}
                  fromName={name(settling.from)}
                  amount={parsedSettleAmt ?? settling.amount}
                  compact
                />
              )
            })()}

            {isOverpay && parsedSettleAmt !== null && (
              <div className="callout warn">
                <div className="callout-body">
                  <b>Cảnh báo trả dư {formatVnd(parsedSettleAmt - settling.amount)}:</b> Phần dư sẽ khiến{' '}
                  <b>{name(settling.to)}</b> thành nợ ngược lại <b>{name(settling.from)}</b>.
                  <div className="row" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => { setSettleAmountStr(String(settling.amount)); setAllowOverpay(false) }}
                    >
                      Cắt về đúng {formatVnd(settling.amount)}
                    </button>
                  </div>
                  <label className="toggle" style={{ marginTop: 6 }}>
                    <input
                      type="checkbox"
                      checked={allowOverpay}
                      onChange={(e) => setAllowOverpay(e.target.checked)}
                    />
                    Chấp nhận trả dư (đảo chiều phần dư)
                  </label>
                </div>
              </div>
            )}

            {err && <div className="err" role="alert">{err}</div>}

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" disabled={busy} onClick={() => setSettling(null)}>Hủy</button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => {
                  const a = settling
                  setSettling(null)
                  onStartPartialRepay(a)
                }}
              >
                Mở form đầy đủ
              </button>
              <button type="button" className="btn primary" disabled={busy} onClick={confirmSettle}>
                {busy ? 'Đang lưu…' : 'Xác nhận đã trả'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
