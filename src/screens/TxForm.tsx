import { ArrowLeftRight, Check, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { addCategory, saveTx } from '../api'
import { pairDebtInfo } from '../lib/debts'
import { computeItemizedShares, parseFeeOrDiscount } from '../lib/itemized'
import { formatVnd, formatVndInput, parseVnd } from '../lib/money'
import { parseQuickTx } from '../lib/quickParse'
import { splitEqual, splitWeighted } from '../lib/split'
import type { ExtraSplitMode, Share, Tx, TxItemized, TxKind } from '../types'
import type { ScreenProps } from './props'

export interface TxPrefill {
  kind: TxKind
  payerId: string
  otherId?: string
  amount: number
  categoryId?: string | null
  note?: string
  isNettingSettlement?: boolean
  shares?: Share[]
  itemized?: TxItemized | null
}

type SplitMode = 'equal' | 'ratio' | 'custom' | 'itemized'
const KINDS: [TxKind, string][] = [['expense', 'Chi chung'], ['loan', 'Cho mượn'], ['repayment', 'Trả nợ']]
const today = () => new Date().toLocaleDateString('sv')

interface ItemDraft {
  id: string
  name: string
  amountStr: string
  memberIds: string[]
}

const uid = () => Math.random().toString(36).slice(2, 9)

export default function TxForm({
  secret,
  data,
  reload,
  myMemberId,
  myMemberName,
  onToast,
  tx,
  prefill,
  onDone,
}: ScreenProps & { tx?: Tx; prefill?: TxPrefill; onDone: (stay?: boolean) => void }) {
  const ids = data.members.map((m) => m.id)
  const amtRef = useRef<HTMLInputElement>(null)

  const initialItemized = tx?.itemized ?? prefill?.itemized ?? null
  const initialShares = tx?.shares ?? prefill?.shares ?? []

  const [quickInput, setQuickInput] = useState('')
  const [kind, setKind] = useState<TxKind>(tx?.kind ?? prefill?.kind ?? 'expense')
  const [payer, setPayer] = useState(tx?.payerId ?? prefill?.payerId ?? myMemberId ?? ids[0] ?? '')
  const [other, setOther] = useState(
    tx && tx.kind !== 'expense' ? tx.shares[0]?.memberId ?? '' : prefill?.otherId ?? ''
  )
  const [amount, setAmount] = useState(
    tx ? formatVndInput(String(tx.amount)) : prefill ? formatVndInput(String(prefill.amount)) : ''
  )
  const [date, setDate] = useState(tx?.date ?? today())
  const [note, setNote] = useState(tx?.note ?? prefill?.note ?? '')
  const [cat, setCat] = useState(tx?.categoryId ?? prefill?.categoryId ?? '')
  const [newCat, setNewCat] = useState('')
  const [newParent, setNewParent] = useState('')
  const [part, setPart] = useState<string[]>(
    (tx && tx.kind === 'expense') || (prefill?.kind === 'expense' && initialShares.length > 0)
      ? initialShares.map((s) => s.memberId)
      : ids
  )
  const [mode, setMode] = useState<SplitMode>(
    initialItemized && initialItemized.items.length > 0
      ? 'itemized'
      : (tx?.kind === 'expense' || prefill?.kind === 'expense') && new Set(initialShares.map((s) => s.amount)).size > 1
        ? 'custom'
        : 'equal'
  )
  const [amts, setAmts] = useState<Record<string, string>>(
    Object.fromEntries(initialShares.map((s) => [s.memberId, formatVndInput(String(s.amount))]))
  )
  const [ratios, setRatios] = useState<Record<string, string>>(Object.fromEntries(ids.map((id) => [id, '1'])))
  const [items, setItems] = useState<ItemDraft[]>(
    initialItemized && initialItemized.items.length > 0
      ? initialItemized.items.map((it) => ({
          id: it.id || uid(),
          name: it.name,
          amountStr: formatVndInput(String(it.amount)),
          memberIds: it.memberIds,
        }))
      : [{ id: uid(), name: '', amountStr: '', memberIds: ids }]
  )
  const [extraFeeStr, setExtraFeeStr] = useState(
    initialItemized?.extraFeeInput ??
      (initialItemized && initialItemized.extraFee > 0 ? formatVndInput(String(initialItemized.extraFee)) : '')
  )
  const [discountStr, setDiscountStr] = useState(
    initialItemized?.discountInput ??
      (initialItemized && initialItemized.discount > 0 ? formatVndInput(String(initialItemized.discount)) : '')
  )
  const [extraMode, setExtraMode] = useState<ExtraSplitMode>(initialItemized?.extraMode ?? 'proportional')
  const [isNettingSettlement, setIsNettingSettlement] = useState(
    !!(tx?.isNettingSettlement ?? prefill?.isNettingSettlement)
  )
  const [allowOverpay, setAllowOverpay] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setErr('')
    setAllowOverpay(false)
  }, [kind, payer, other, amount, date, cat, newCat, part, mode, amts, ratios, items, extraFeeStr, discountStr, extraMode])

  const itemSubtotal = useMemo(
    () =>
      items.reduce((sum, it) => {
        const amt = parseVnd(it.amountStr) ?? 0
        return amt > 0 && it.memberIds.length > 0 ? sum + amt : sum
      }, 0),
    [items]
  )

  const extraParsed = useMemo(() => parseFeeOrDiscount(extraFeeStr, itemSubtotal, 200), [extraFeeStr, itemSubtotal])
  const discountParsed = useMemo(() => parseFeeOrDiscount(discountStr, itemSubtotal, 100), [discountStr, itemSubtotal])

  const itemizedPayload = useMemo<TxItemized>(() => ({
    items: items.map((it) => ({
      id: it.id,
      name: it.name.trim(),
      amount: parseVnd(it.amountStr) ?? 0,
      memberIds: it.memberIds,
    })),
    extraFee: extraParsed.amount,
    discount: discountParsed.amount,
    extraMode,
    extraFeeInput: extraFeeStr.trim() || undefined,
    discountInput: discountStr.trim() || undefined,
  }), [items, extraParsed.amount, discountParsed.amount, extraMode, extraFeeStr, discountStr])

  const itemizedRes = useMemo(
    () => computeItemizedShares(itemizedPayload, payer),
    [itemizedPayload, payer]
  )

  const total = kind === 'expense' && mode === 'itemized'
    ? (itemizedRes.total > 0 ? itemizedRes.total : null)
    : parseVnd(amount)
  const quickDraft = useMemo(
    () => (!tx && quickInput.trim() ? parseQuickTx(quickInput, data.members, data.categories, myMemberId) : null),
    [tx, quickInput, data.members, data.categories, myMemberId]
  )
  const parents = data.categories.filter((c) => !c.parentId)
  const customSum = part.reduce((s, id) => s + (parseVnd(amts[id] ?? '') ?? 0), 0)
  const diff = total === null ? null : total - customSum
  const ratioWeights = part.map((memberId) => ({ memberId, weight: Number((ratios[memberId] ?? '1').replace(',', '.')) }))
  const ratioShares = total !== null ? splitWeighted(total, ratioWeights, payer) : []
  const ratioMap = new Map(ratioShares.map((s) => [s.memberId, s.amount]))

  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? '?'

  // Repayment debt safeguard (exclude currently edited tx so numbers reflect remaining debt)
  const otherTxs = useMemo(
    () => (tx ? data.transactions.filter((t) => t.id !== tx.id) : data.transactions),
    [data.transactions, tx]
  )
  const repayInfo = useMemo(() => {
    if (kind !== 'repayment' || !payer || !other || payer === other) return null
    return pairDebtInfo(otherTxs, payer, other)
  }, [kind, payer, other, otherTxs])

  const effectiveOwed = repayInfo ? Math.max(repayInfo.pairwiseOwed, repayInfo.minimalOwed) : 0
  const isReverseDebt = !!(repayInfo && repayInfo.pairwiseReverse > 0 && effectiveOwed === 0)
  const isRepayOverpay = !!(repayInfo && total !== null && total > effectiveOwed)

  async function save(stayAndContinue: boolean) {
    if (busy) return
    setErr('')
    if (total === null) return setErr('Số tiền không hợp lệ. Ví dụ: 150.000, 150k, hoặc 45k + 30k.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr('Chọn ngày hợp lệ.')
    if (!payer) return setErr('Chọn người trả tiền.')

    let shares: Share[]
    let savedItemized: TxItemized | null = null
    if (kind === 'expense') {
      if (mode === 'itemized') {
        if (extraParsed.invalid) return setErr('VAT / Phí ship không hợp lệ (VD: 25k hoặc 8%).')
        if (discountParsed.invalid) return setErr('Giảm giá / Voucher không hợp lệ (VD: 30k hoặc 10%).')
        if (itemizedRes.error) return setErr(itemizedRes.error)
        shares = itemizedRes.shares
        savedItemized = {
          ...itemizedPayload,
          items: itemizedPayload.items.filter((it) => it.amount > 0 && it.memberIds.length > 0),
        }
      } else {
        if (part.length === 0) return setErr('Chọn ít nhất một người tham gia.')
        if (mode === 'custom') {
          const bad = part.find((id) => {
            const raw = (amts[id] ?? '').trim()
            return raw !== '' && raw !== '0' && parseVnd(raw) === null
          })
          if (bad) return setErr(`Số tiền của ${name(bad)} không hợp lệ.`)
          shares = part
            .map((memberId) => ({ memberId, amount: parseVnd(amts[memberId] ?? '') ?? 0 }))
            .filter((s) => s.amount > 0)
          if (shares.length === 0) return setErr('Nhập số tiền cho ít nhất một người.')
          if (diff !== 0) return setErr(`Tổng các phần lệch ${formatVnd(Math.abs(diff!))} so với số tiền.`)
        } else if (mode === 'ratio') {
          if (ratioWeights.some((w) => !Number.isFinite(w.weight) || w.weight < 0)) {
            return setErr('Tỷ lệ/phần phải là số không âm.')
          }
          shares = ratioShares
          if (shares.length === 0) return setErr('Nhập tỷ lệ lớn hơn 0 cho ít nhất một người.')
        } else {
          shares = splitEqual(total, part, payer)
        }
      }
    } else {
      if (!other) return setErr(kind === 'loan' ? 'Chọn người mượn.' : 'Chọn người nhận.')
      if (other === payer) return setErr('Hai người phải khác nhau.')
      if (kind === 'repayment' && isRepayOverpay && !allowOverpay) {
        return setErr('Số tiền trả vượt quá công nợ hiện tại. Vui lòng xác nhận trả dư hoặc cắt về đúng số nợ.')
      }
      shares = [{ memberId: other, amount: total }]
    }

    setBusy(true)
    try {
      let categoryId = kind === 'expense' && cat ? cat : null
      if (kind === 'expense' && newCat.trim()) {
        categoryId = await addCategory(secret, newCat, newParent || null, data.viewSecret)
        setCat(categoryId)
        setNewCat('')
      }
      await saveTx(
        secret,
        {
          id: tx?.id,
          kind,
          payerId: payer,
          amount: total,
          categoryId,
          note,
          date,
          isNettingSettlement: kind === 'repayment' ? isNettingSettlement : false,
          updatedByName: myMemberName ?? undefined,
          itemized: kind === 'expense' ? savedItemized : null,
          shares,
        },
        data.viewSecret
      )
      await reload()
      if (stayAndContinue) {
        setAmount('')
        setNote('')
        setAmts({})
        setItems([{ id: uid(), name: '', amountStr: '', memberIds: ids }])
        setExtraFeeStr('')
        setDiscountStr('')
        setAllowOverpay(false)
        setBusy(false)
        onToast('Đã lưu giao dịch. Tiếp tục nhập khoản mới.')
        setTimeout(() => amtRef.current?.focus(), 50)
      } else {
        onToast(tx ? 'Đã cập nhật giao dịch.' : 'Đã thêm giao dịch mới.')
        onDone(false)
      }
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  if (data.members.length < 2) {
    return <p className="empty">Cần ít nhất 2 thành viên. Thêm ở tab “Loại & thành viên”.</p>
  }

  const sel = (id: string, v: string, set: (s: string) => void, label: string, skip?: string) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={v} onChange={(e) => set(e.target.value)}>
        <option value="">Chọn…</option>
        {data.members
          .filter((m) => m.id !== skip)
          .map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
      </select>
    </div>
  )

  function applyQuickDraft() {
    if (!quickDraft) return
    setKind(quickDraft.kind)
    setPayer(quickDraft.payerId)
    if (quickDraft.kind !== 'expense') {
      setOther(quickDraft.otherId)
    } else {
      setPart(quickDraft.participantIds)
      setMode('equal')
    }
    if (quickDraft.amount !== null) setAmount(formatVndInput(String(quickDraft.amount)))
    setCat(quickDraft.categoryId || '')
    setNote(quickDraft.note)
    setQuickInput('')
    onToast('Đã điền vào form bên dưới.')
    setTimeout(() => amtRef.current?.focus(), 30)
  }

  async function saveQuickDirectly() {
    if (!quickDraft || !quickDraft.ready || quickDraft.amount === null || busy) return
    setBusy(true); setErr('')
    try {
      const shares = quickDraft.kind === 'expense'
        ? splitEqual(quickDraft.amount, quickDraft.participantIds, quickDraft.payerId)
        : [{ memberId: quickDraft.otherId, amount: quickDraft.amount }]
      await saveTx(
        secret,
        {
          kind: quickDraft.kind,
          payerId: quickDraft.payerId,
          amount: quickDraft.amount,
          categoryId: quickDraft.kind === 'expense' && quickDraft.categoryId ? quickDraft.categoryId : null,
          note: quickDraft.note,
          date,
          isNettingSettlement: false,
          updatedByName: myMemberName ?? undefined,
          shares,
        },
        data.viewSecret
      )
      setQuickInput('')
      await reload()
      onToast('Đã lưu nhanh giao dịch.')
      onDone(false)
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save(false)
      }}
      style={{ maxWidth: 540 }}
    >
      {!tx && (
        <div className="card quick-bar">
          <label htmlFor="quick-tx" className="quick-label">
            <Sparkles size={14} />Nhập nhanh 1 dòng (tùy chọn)
          </label>
          <input
            id="quick-tx"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && quickDraft) {
                e.preventDefault()
                applyQuickDraft()
              }
            }}
            placeholder="VD: An trả lẩu 450k cho An Bình Chi · hoặc cafe 120k trừ Minh"
          />
          {quickDraft && (
            <div className="quick-preview">
              {quickDraft.ready && quickDraft.amount !== null ? (
                <>
                  <div className="muted" style={{ flex: 1 }}>
                    <b>{quickDraft.kind === 'expense' ? 'Chi chung' : quickDraft.kind === 'loan' ? 'Cho mượn' : 'Trả nợ'}</b>
                    {' · '}{name(quickDraft.payerId)}
                    {quickDraft.kind === 'expense'
                      ? ` · ${formatVnd(quickDraft.amount)} · chia ${quickDraft.participantIds.length} người`
                      : ` → ${name(quickDraft.otherId)} · ${formatVnd(quickDraft.amount)}`}
                    {quickDraft.note ? ` · ${quickDraft.note}` : ''}
                  </div>
                  <div className="row">
                    <button type="button" className="btn sm" onClick={applyQuickDraft}>Điền form</button>
                    <button type="button" className="btn sm primary" disabled={busy} onClick={() => void saveQuickDirectly()}>
                      Lưu ngay
                    </button>
                  </div>
                </>
              ) : (
                <div className="muted">{quickDraft.reason}</div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="seg" style={{ marginBottom: 12 }}>
        {KINDS.map(([k, l]) => (
          <button type="button" key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
            {l}
          </button>
        ))}
      </div>

      {!(kind === 'expense' && mode === 'itemized') && (
        <div className="field">
          <label htmlFor="amt">Số tiền (VNĐ — hỗ trợ 150k, 1.5tr hoặc 45k + 30k)</label>
          <input
            ref={amtRef}
            id="amt"
            inputMode="text"
            autoFocus={!prefill}
            placeholder="150.000 hoặc 45k + 30k"
            value={amount}
            onChange={(e) => setAmount(formatVndInput(e.target.value))}
          />
          {total !== null && /[a-zA-Z+-]/.test(amount) && (
            <div className="pos" style={{ fontSize: 13 }}>= {formatVnd(total)}</div>
          )}
        </div>
      )}

      {sel(
        'payer',
        payer,
        (v) => { setPayer(v); if (v && v === other) setOther('') },
        kind === 'loan' ? 'Người cho mượn (trả tiền)' : kind === 'repayment' ? 'Người trả nợ' : 'Người trả tiền'
      )}

      {kind !== 'expense' &&
        sel('other', other, setOther, kind === 'loan' ? 'Người mượn' : 'Người nhận lại', payer)}

      {/* Repayment Safeguards */}
      {kind === 'repayment' && repayInfo && (
        <div style={{ marginBottom: 12 }}>
          {effectiveOwed > 0 && (
            <div className="callout info">
              <div className="callout-body">
                <b>{name(payer)}</b> hiện đang nợ <b>{name(other)}</b>:{' '}
                <b>{formatVnd(effectiveOwed)}</b>
                {repayInfo.pairwiseOwed !== repayInfo.minimalOwed && (
                  <span className="muted">
                    {' '}(từng cặp: {formatVnd(repayInfo.pairwiseOwed)}, tối giản: {formatVnd(repayInfo.minimalOwed)})
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn sm"
                onClick={() => setAmount(formatVndInput(String(effectiveOwed)))}
              >
                Điền đúng số nợ
              </button>
            </div>
          )}

          {isReverseDebt && (
            <div className="callout danger">
              <div className="callout-body">
                <b>Cẩn thận ngược chiều:</b> Hiện tại <b>{name(other)}</b> mới là người đang nợ{' '}
                <b>{name(payer)}</b> {formatVnd(repayInfo.pairwiseReverse)}. Nếu ghi tiếp chiều này, nợ sẽ tăng lên.
              </div>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  const p = payer
                  setPayer(other)
                  setOther(p)
                }}
              >
                <ArrowLeftRight size={14} />Đổi chiều
              </button>
            </div>
          )}

          {isRepayOverpay && total !== null && (
            <div className="callout warn">
              <div className="callout-body">
                <b>Trả dư {formatVnd(total - effectiveOwed)}:</b>{' '}
                {effectiveOwed === 0
                  ? `${name(payer)} hiện không nợ ${name(other)}.`
                  : `Vượt quá số nợ ${formatVnd(effectiveOwed)}.`}{' '}
                Phần dư sẽ chuyển thành <b>{name(other)} nợ ngược lại {name(payer)}</b>.
                <div className="row" style={{ marginTop: 6 }}>
                  {effectiveOwed > 0 && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => setAmount(formatVndInput(String(effectiveOwed)))}
                    >
                      Cắt về {formatVnd(effectiveOwed)}
                    </button>
                  )}
                </div>
                <label className="toggle" style={{ marginTop: 4 }}>
                  <input
                    type="checkbox"
                    checked={allowOverpay}
                    onChange={(e) => setAllowOverpay(e.target.checked)}
                  />
                  Tôi xác nhận trả dư (phần dư tính là {name(other)} nợ lại {name(payer)})
                </label>
              </div>
            </div>
          )}

          <label className="toggle">
            <input
              type="checkbox"
              checked={isNettingSettlement}
              onChange={(e) => setIsNettingSettlement(e.target.checked)}
            />
            Đánh dấu là khoản trả theo bù trừ (trả hộ qua người thứ ba)
          </label>
        </div>
      )}

      {kind === 'expense' && (
        <>
          <div className="field">
            <label htmlFor="cat">Loại chi (không bắt buộc)</label>
            <select id="cat" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">Chưa phân loại</option>
              {parents.map((p) => (
                <optgroup key={p.id} label={p.name}>
                  <option value={p.id}>{p.name}</option>
                  {data.categories
                    .filter((c) => c.parentId === p.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{p.name} › {c.name}</option>
                    ))}
                </optgroup>
              ))}
            </select>
            <div className="row" style={{ marginTop: 4 }}>
              <input
                style={{ flex: 1, minWidth: 120 }}
                aria-label="Loại mới"
                placeholder="Hoặc gõ loại mới"
                value={newCat}
                maxLength={60}
                onChange={(e) => setNewCat(e.target.value)}
              />
              <select
                aria-label="Loại cha của loại mới"
                style={{ width: 'auto' }}
                value={newParent}
                onChange={(e) => setNewParent(e.target.value)}
              >
                <option value="">Không có loại cha</option>
                {parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          </div>

          {mode !== 'itemized' && (
            <div className="field">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <label>Ai tham gia ({part.length}/{data.members.length})</label>
                <div className="row">
                  <button type="button" className="btn sm" onClick={() => setPart(ids)}>Chọn tất cả</button>
                  <button type="button" className="btn sm" onClick={() => setPart([])}>Bỏ chọn</button>
                </div>
              </div>
              <div className="row">
                {data.members.map((m) => (
                  <label key={m.id} className="toggle">
                    <input
                      type="checkbox"
                      checked={part.includes(m.id)}
                      onChange={(e) => setPart(e.target.checked ? [...part, m.id] : part.filter((x) => x !== m.id))}
                    />
                    {m.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="seg" style={{ marginBottom: 12 }}>
            <button type="button" className={mode === 'equal' ? 'on' : ''} onClick={() => setMode('equal')}>Chia đều</button>
            <button type="button" className={mode === 'ratio' ? 'on' : ''} onClick={() => setMode('ratio')}>Theo phần</button>
            <button type="button" className={mode === 'custom' ? 'on' : ''} onClick={() => setMode('custom')}>Nhập tiền</button>
            <button type="button" className={mode === 'itemized' ? 'on' : ''} onClick={() => setMode('itemized')}>Theo món</button>
          </div>

          {mode === 'itemized' && (
            <div className="card itemized-box" style={{ marginBottom: 12 }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <b>Danh sách món ({items.length})</b>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => setItems([...items, { id: uid(), name: '', amountStr: '', memberIds: ids }])}
                >
                  <Plus size={14} />Thêm món
                </button>
              </div>

              <div className="item-list">
                {items.map((it, idx) => (
                  <div key={it.id} className="item-row">
                    <div className="row" style={{ gap: 6 }}>
                      <input
                        aria-label={`Tên món ${idx + 1}`}
                        placeholder={`Món ${idx + 1} (VD: Lẩu thái)`}
                        value={it.name}
                        maxLength={80}
                        onChange={(e) =>
                          setItems(items.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x)))
                        }
                        style={{ flex: 1, minWidth: 110 }}
                      />
                      <input
                        aria-label={`Giá món ${idx + 1}`}
                        inputMode="text"
                        placeholder="Giá (VD: 150k)"
                        value={it.amountStr}
                        onChange={(e) =>
                          setItems(items.map((x) => (x.id === it.id ? { ...x, amountStr: formatVndInput(e.target.value) } : x)))
                        }
                        style={{ width: 120 }}
                      />
                      {items.length > 1 && (
                        <button
                          type="button"
                          className="btn sm danger icon-btn"
                          aria-label="Xóa món"
                          onClick={() => setItems(items.filter((x) => x.id !== it.id))}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <div className="chip-row">
                      <button
                        type="button"
                        className={'chip' + (it.memberIds.length === ids.length ? ' on' : '')}
                        onClick={() =>
                          setItems(
                            items.map((x) =>
                              x.id === it.id ? { ...x, memberIds: x.memberIds.length === ids.length ? [] : ids } : x
                            )
                          )
                        }
                      >
                        Tất cả
                      </button>
                      {data.members.map((m) => {
                        const active = it.memberIds.includes(m.id)
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className={'chip' + (active ? ' on' : '')}
                            onClick={() =>
                              setItems(
                                items.map((x) =>
                                  x.id === it.id
                                    ? {
                                        ...x,
                                        memberIds: active
                                          ? x.memberIds.filter((id) => id !== m.id)
                                          : [...x.memberIds, m.id],
                                      }
                                    : x
                                )
                              )
                            }
                          >
                            {m.name}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid2" style={{ marginTop: 10 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="extra-fee">VAT / Phí ship (+)</label>
                  <input
                    id="extra-fee"
                    inputMode="text"
                    placeholder="0, 25k hoặc 8%"
                    value={extraFeeStr}
                    onChange={(e) => {
                      const v = e.target.value
                      setExtraFeeStr(v.includes('%') ? v : formatVndInput(v))
                    }}
                  />
                  {extraParsed.invalid ? (
                    <div className="err">Nhập số tiền hoặc % (0–200%)</div>
                  ) : extraFeeStr.trim() && extraParsed.amount > 0 ? (
                    <div className="pos" style={{ fontSize: 12 }}>
                      = +{formatVnd(extraParsed.amount)}{extraParsed.percent !== undefined ? ` (${extraParsed.percent}%)` : ''}
                    </div>
                  ) : null}
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="disc-fee">Giảm giá / Voucher (−)</label>
                  <input
                    id="disc-fee"
                    inputMode="text"
                    placeholder="0, 30k hoặc 10%"
                    value={discountStr}
                    onChange={(e) => {
                      const v = e.target.value
                      setDiscountStr(v.includes('%') ? v : formatVndInput(v))
                    }}
                  />
                  {discountParsed.invalid ? (
                    <div className="err">Nhập số tiền hoặc % (0–100%)</div>
                  ) : discountStr.trim() && discountParsed.amount > 0 ? (
                    <div className="pos" style={{ fontSize: 12 }}>
                      = −{formatVnd(discountParsed.amount)}{discountParsed.percent !== undefined ? ` (${discountParsed.percent}%)` : ''}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="seg" style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className={extraMode === 'proportional' ? 'on' : ''}
                  onClick={() => setExtraMode('proportional')}
                >
                  Phí/giảm theo tỷ lệ món
                </button>
                <button
                  type="button"
                  className={extraMode === 'equal' ? 'on' : ''}
                  onClick={() => setExtraMode('equal')}
                >
                  Phí/giảm chia đều
                </button>
              </div>

              <div className="itemized-summary">
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span>Tổng bill ({formatVnd(itemizedRes.subtotal)} món):</span>
                  <b className={itemizedRes.total > 0 ? 'pos' : 'err'}>{formatVnd(itemizedRes.total)}</b>
                </div>
                {itemizedRes.breakdown.length > 0 && (
                  <div style={{ display: 'grid', gap: 3, marginTop: 6 }}>
                    {itemizedRes.breakdown.map((b) => (
                      <div key={b.memberId} className="row" style={{ justifyContent: 'space-between', fontSize: 12 }}>
                        <span>{name(b.memberId)}</span>
                        <span className="muted">
                          {formatVnd(b.itemSubtotal)}
                          {b.adjustment !== 0 && (
                            <> {b.adjustment > 0 ? '+' : '−'} {formatVnd(Math.abs(b.adjustment))}</>
                          )}
                          {' = '}
                          <b style={{ color: 'var(--ink)' }}>{formatVnd(b.finalAmount)}</b>
                        </span>
                      </div>
                    ))}
                    {(extraParsed.amount > 0 || discountParsed.amount > 0) && itemizedRes.allSubtotalsEqual && (
                      <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                        Tiền món của mọi người đang bằng nhau nên 2 cách chia cho kết quả giống nhau.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {mode === 'ratio' && (
            <div className="field">
              {part.map((id) => (
                <div className="row" key={id} style={{ marginBottom: 6 }}>
                  <span style={{ width: 100 }}>{name(id)}</span>
                  <input
                    inputMode="decimal"
                    aria-label={'Tỷ lệ của ' + name(id)}
                    value={ratios[id] ?? '1'}
                    onChange={(e) => setRatios({ ...ratios, [id]: e.target.value })}
                    style={{ width: 84 }}
                  />
                  <span className="muted">{formatVnd(ratioMap.get(id) ?? 0)}</span>
                </div>
              ))}
            </div>
          )}

          {mode === 'custom' && (
            <div className="field">
              {part.map((id) => (
                <div className="row" key={id} style={{ marginBottom: 6 }}>
                  <span style={{ width: 100 }}>{name(id)}</span>
                  <input
                    inputMode="text"
                    aria-label={'Phần của ' + name(id)}
                    value={amts[id] ?? ''}
                    onChange={(e) => setAmts({ ...amts, [id]: formatVndInput(e.target.value) })}
                    style={{ flex: 1 }}
                  />
                </div>
              ))}
              <div className={diff === 0 ? 'pos' : 'err'}>
                {diff === null ? 'Nhập số tiền ở trên' : diff === 0 ? 'Đã khớp 100%' : `Còn lệch ${formatVnd(Math.abs(diff))}`}
              </div>
            </div>
          )}
        </>
      )}

      <div className="grid2">
        <div className="field">
          <label htmlFor="dt">Ngày</label>
          <input id="dt" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="nt">Ghi chú</label>
          <input id="nt" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Tùy chọn" />
        </div>
      </div>

      {err && <div className="err" role="alert">{err}</div>}

      <div className="row">
        <button className="btn primary" disabled={busy}>
          <Check size={16} />{tx ? 'Lưu thay đổi' : 'Lưu'}
        </button>
        {!tx && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void save(true)}
          >
            <Plus size={16} />Lưu & thêm tiếp
          </button>
        )}
        {tx && (
          <button type="button" className="btn" onClick={() => onDone(false)}>
            Hủy
          </button>
        )}
      </div>
    </form>
  )
}
