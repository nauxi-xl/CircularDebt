import { ArrowLeftRight, Check, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { addCategory, saveTx } from '../api'
import { pairDebtInfo } from '../lib/debts'
import { computeItemizedShares, parseFeeOrDiscount } from '../lib/itemized'
import { formatVnd, formatVndInput, parseVnd } from '../lib/money'
import { parseQuickBatchItems, parseQuickBatchTxs, parseQuickTx, type QuickTxDraft } from '../lib/quickParse'
import { splitEqual, splitWeighted } from '../lib/split'
import { stripVietnamese } from '../lib/vietqr'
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
  const quickRef = useRef<HTMLTextAreaElement>(null)

  const initialItemized = tx?.itemized ?? prefill?.itemized ?? null
  const initialShares = tx?.shares ?? prefill?.shares ?? []

  const [quickInput, setQuickInput] = useState('')
  const [quickCursor, setQuickCursor] = useState(0)
  const [batchMode, setBatchMode] = useState<'txs' | 'items'>('txs')
  const [batchChecked, setBatchChecked] = useState<Record<number, boolean>>({})
  const [quickOverrides, setQuickOverrides] = useState<Partial<QuickTxDraft>>({})
  const [activeQuickChip, setActiveQuickChip] = useState<'kind' | 'payer' | 'split' | 'date' | 'cat' | null>(null)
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

  const nonEmptyLines = useMemo(
    () => quickInput.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
    [quickInput]
  )
  const isBatch = !tx && nonEmptyLines.length >= 2

  const rawQuickDraft = useMemo(
    () => (!tx && !isBatch && quickInput.trim() ? parseQuickTx(quickInput, data.members, data.categories, myMemberId) : null),
    [tx, isBatch, quickInput, data.members, data.categories, myMemberId]
  )

  const quickDraft = useMemo<QuickTxDraft | null>(() => {
    if (!rawQuickDraft) return null
    const merged: QuickTxDraft = { ...rawQuickDraft, ...quickOverrides }
    if (merged.kind !== 'expense' && (!merged.otherId || merged.otherId === merged.payerId)) {
      merged.otherId = data.members.find((m) => m.id !== merged.payerId)?.id ?? ''
    }
    if (merged.amount !== null && merged.payerId) {
      if (merged.kind === 'expense' && merged.participantIds.length > 0 && merged.splitMode !== 'custom') {
        merged.ready = true
        merged.reason = undefined
      } else if (merged.kind !== 'expense' && merged.otherId && merged.otherId !== merged.payerId) {
        merged.ready = true
        merged.reason = undefined
      }
    }
    return merged
  }, [rawQuickDraft, quickOverrides, data.members])

  const batchTxs = useMemo(
    () => (isBatch && batchMode === 'txs' ? parseQuickBatchTxs(quickInput, data.members, data.categories, myMemberId) : []),
    [isBatch, batchMode, quickInput, data.members, data.categories, myMemberId]
  )
  const batchItems = useMemo(
    () => (isBatch && batchMode === 'items' ? parseQuickBatchItems(quickInput, data.members) : []),
    [isBatch, batchMode, quickInput, data.members]
  )

  useEffect(() => {
    if (!isBatch) return
    const next: Record<number, boolean> = {}
    if (batchMode === 'txs') {
      for (const line of batchTxs) next[line.lineIndex] = line.draft.ready
    } else {
      for (const line of batchItems) next[line.lineIndex] = line.ready
    }
    setBatchChecked(next)
  }, [isBatch, batchMode, batchTxs, batchItems])

  const triggerMatch = useMemo(() => {
    if (tx) return null
    const before = quickInput.slice(0, quickCursor)
    const m = /(?:^|\s)([@#])([^\s@#]*)$/.exec(before)
    if (!m) return null
    return {
      sigil: m[1] as '@' | '#',
      query: stripVietnamese(m[2]).toLowerCase(),
      start: m.index + m[0].indexOf(m[1]),
      end: quickCursor,
    }
  }, [tx, quickInput, quickCursor])

  const suggestMembers = useMemo(() => {
    if (!triggerMatch || triggerMatch.sigil !== '@') return []
    return data.members.filter((m) => stripVietnamese(m.name).toLowerCase().includes(triggerMatch.query)).slice(0, 8)
  }, [triggerMatch, data.members])

  const suggestCats = useMemo(() => {
    if (!triggerMatch || triggerMatch.sigil !== '#') return []
    return data.categories.filter((c) => stripVietnamese(c.name).toLowerCase().includes(triggerMatch.query)).slice(0, 8)
  }, [triggerMatch, data.categories])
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

  function insertSuggestion(textToInsert: string) {
    if (!triggerMatch) return
    const next = quickInput.slice(0, triggerMatch.start) + textToInsert + ' ' + quickInput.slice(triggerMatch.end)
    const nextPos = triggerMatch.start + textToInsert.length + 1
    setQuickInput(next)
    setQuickOverrides({})
    setQuickCursor(nextPos)
    setTimeout(() => {
      quickRef.current?.focus()
      quickRef.current?.setSelectionRange(nextPos, nextPos)
    }, 10)
  }

  function applyQuickDraft() {
    if (!quickDraft) return
    setKind(quickDraft.kind)
    setPayer(quickDraft.payerId)
    if (quickDraft.kind !== 'expense') {
      setOther(quickDraft.otherId)
    } else {
      setPart(quickDraft.participantIds)
      if (quickDraft.splitMode === 'custom' && quickDraft.customAmounts) {
        setMode('custom')
        setAmts(Object.fromEntries(Object.entries(quickDraft.customAmounts).map(([id, v]) => [id, formatVndInput(String(v))])))
      } else if (quickDraft.splitMode === 'ratio' && quickDraft.ratios) {
        setMode('ratio')
        setRatios(Object.fromEntries(ids.map((id) => [id, String(quickDraft.ratios?.[id] ?? 0)])))
      } else {
        setMode('equal')
      }
    }
    if (quickDraft.amount !== null) setAmount(formatVndInput(String(quickDraft.amount)))
    if (quickDraft.dateExplicit) setDate(quickDraft.date)
    setCat(quickDraft.categoryId || '')
    setNote(quickDraft.note)
    setQuickInput('')
    setQuickOverrides({})
    setActiveQuickChip(null)
    onToast('Đã điền vào form bên dưới.')
    setTimeout(() => amtRef.current?.focus(), 30)
  }

  async function saveQuickDirectly() {
    if (!quickDraft || !quickDraft.ready || quickDraft.amount === null || busy) return
    setBusy(true); setErr('')
    try {
      const shares =
        quickDraft.kind !== 'expense'
          ? [{ memberId: quickDraft.otherId, amount: quickDraft.amount }]
          : quickDraft.splitMode === 'custom' && quickDraft.shares
            ? quickDraft.shares
            : quickDraft.splitMode === 'ratio' && quickDraft.ratios
              ? splitWeighted(
                  quickDraft.amount,
                  quickDraft.participantIds.map((memberId) => ({ memberId, weight: quickDraft.ratios![memberId] ?? 1 })),
                  quickDraft.payerId
                )
              : splitEqual(quickDraft.amount, quickDraft.participantIds, quickDraft.payerId)
      await saveTx(
        secret,
        {
          kind: quickDraft.kind,
          payerId: quickDraft.payerId,
          amount: quickDraft.amount,
          categoryId: quickDraft.kind === 'expense' && quickDraft.categoryId ? quickDraft.categoryId : null,
          note: quickDraft.note,
          date: quickDraft.dateExplicit ? quickDraft.date : date,
          isNettingSettlement: false,
          updatedByName: myMemberName ?? undefined,
          shares,
        },
        data.viewSecret
      )
      setQuickInput('')
      setQuickOverrides({})
      setActiveQuickChip(null)
      await reload()
      onToast('Đã lưu nhanh giao dịch.')
      onDone(false)
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  async function saveBatchTxs() {
    const selected = batchTxs.filter((l) => batchChecked[l.lineIndex] && l.draft.ready && l.draft.amount !== null)
    if (selected.length === 0 || busy) return
    setBusy(true); setErr('')
    try {
      for (const { draft } of selected) {
        const amt = draft.amount!
        const shares =
          draft.kind !== 'expense'
            ? [{ memberId: draft.otherId, amount: amt }]
            : draft.splitMode === 'custom' && draft.shares
              ? draft.shares
              : draft.splitMode === 'ratio' && draft.ratios
                ? splitWeighted(amt, draft.participantIds.map((memberId) => ({ memberId, weight: draft.ratios![memberId] ?? 1 })), draft.payerId)
                : splitEqual(amt, draft.participantIds, draft.payerId)
        await saveTx(
          secret,
          {
            kind: draft.kind,
            payerId: draft.payerId,
            amount: amt,
            categoryId: draft.kind === 'expense' && draft.categoryId ? draft.categoryId : null,
            note: draft.note,
            date: draft.date,
            isNettingSettlement: false,
            updatedByName: myMemberName ?? undefined,
            shares,
          },
          data.viewSecret
        )
      }
      setQuickInput('')
      setQuickOverrides({})
      await reload()
      onToast(`Đã lưu ${selected.length} giao dịch.`)
      onDone(false)
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  function applyBatchItemsToForm() {
    const selected = batchItems.filter((l) => batchChecked[l.lineIndex] && l.ready && l.amount !== null)
    if (selected.length === 0) return
    setKind('expense')
    setMode('itemized')
    setItems(
      selected.map((l) => ({
        id: uid(),
        name: l.name,
        amountStr: formatVndInput(String(l.amount!)),
        memberIds: l.memberIds,
      }))
    )
    setQuickInput('')
    setQuickOverrides({})
    onToast(`Đã chuyển ${selected.length} món sang Chia theo món.`)
  }

  const catName = (id: string) => data.categories.find((c) => c.id === id)?.name ?? 'Chưa phân loại'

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
            <Sparkles size={14} />Nhập nhanh (1 dòng hoặc dán nhiều dòng)
          </label>
          <textarea
            ref={quickRef}
            id="quick-tx"
            rows={Math.min(5, Math.max(1, quickInput.split(/\r?\n/).length))}
            value={quickInput}
            onChange={(e) => {
              setQuickInput(e.target.value)
              setQuickCursor(e.target.selectionStart ?? e.target.value.length)
              setQuickOverrides({})
              setActiveQuickChip(null)
            }}
            onClick={(e) => setQuickCursor((e.target as HTMLTextAreaElement).selectionStart ?? 0)}
            onKeyUp={(e) => setQuickCursor((e.target as HTMLTextAreaElement).selectionStart ?? 0)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !isBatch && quickDraft) {
                e.preventDefault()
                applyQuickDraft()
              }
            }}
            placeholder="VD: hôm qua An trả lẩu 45k*3 + 20k cho @An @Bình #ĂnUống · hoặc dán nhiều dòng"
            style={{ resize: 'vertical', minHeight: 40 }}
          />

          {/* @member and #category quick suggestion chips */}
          {(suggestMembers.length > 0 || suggestCats.length > 0) && (
            <div className="quick-suggest">
              {suggestMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="chip on"
                  onClick={() => insertSuggestion(`@${m.name}`)}
                >
                  @{m.name}
                </button>
              ))}
              {suggestCats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="chip on"
                  onClick={() => insertSuggestion(`#${c.name}`)}
                >
                  #{c.name}
                </button>
              ))}
            </div>
          )}

          {/* Single-line Interactive Preview Chips */}
          {!isBatch && quickDraft && (
            <div className="quick-preview" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="quick-chips">
                <button
                  type="button"
                  className={'quick-chip' + (activeQuickChip === 'kind' ? ' on' : '')}
                  onClick={() => setActiveQuickChip(activeQuickChip === 'kind' ? null : 'kind')}
                >
                  {quickDraft.kind === 'expense' ? 'Chi chung' : quickDraft.kind === 'loan' ? 'Cho mượn' : 'Trả nợ'}
                </button>
                <button
                  type="button"
                  className={'quick-chip' + (activeQuickChip === 'payer' ? ' on' : '')}
                  onClick={() => setActiveQuickChip(activeQuickChip === 'payer' ? null : 'payer')}
                >
                  Trả: <b>{name(quickDraft.payerId)}</b>
                </button>
                {quickDraft.amount !== null && (
                  <span className="quick-chip">
                    <b className="pos">{formatVnd(quickDraft.amount)}</b>
                  </span>
                )}
                <button
                  type="button"
                  className={'quick-chip' + (activeQuickChip === 'split' ? ' on' : '')}
                  onClick={() => setActiveQuickChip(activeQuickChip === 'split' ? null : 'split')}
                >
                  {quickDraft.kind === 'expense'
                    ? quickDraft.splitMode === 'custom'
                      ? `Chia lẻ (${quickDraft.participantIds.length})`
                      : quickDraft.splitMode === 'ratio'
                        ? `Theo phần (${quickDraft.participantIds.length})`
                        : `Chia ${quickDraft.participantIds.length} người`
                    : `→ ${quickDraft.otherId ? name(quickDraft.otherId) : '?'}`}
                </button>
                <button
                  type="button"
                  className={'quick-chip' + (activeQuickChip === 'date' ? ' on' : '')}
                  onClick={() => setActiveQuickChip(activeQuickChip === 'date' ? null : 'date')}
                >
                  {quickDraft.date}
                </button>
                {quickDraft.kind === 'expense' && (
                  <button
                    type="button"
                    className={'quick-chip' + (activeQuickChip === 'cat' ? ' on' : '')}
                    onClick={() => setActiveQuickChip(activeQuickChip === 'cat' ? null : 'cat')}
                  >
                    {quickDraft.categoryId ? catName(quickDraft.categoryId) : 'Loại chi'}
                  </button>
                )}
              </div>

              {activeQuickChip === 'kind' && (
                <div className="quick-pop">
                  {KINDS.map(([k, l]) => (
                    <button
                      key={k}
                      type="button"
                      className={'chip' + (quickDraft.kind === k ? ' on' : '')}
                      onClick={() => { setQuickOverrides({ ...quickOverrides, kind: k }); setActiveQuickChip(null) }}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              )}

              {activeQuickChip === 'payer' && (
                <div className="quick-pop">
                  {data.members.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={'chip' + (quickDraft.payerId === m.id ? ' on' : '')}
                      onClick={() => { setQuickOverrides({ ...quickOverrides, payerId: m.id }); setActiveQuickChip(null) }}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              )}

              {activeQuickChip === 'split' && (
                <div className="quick-pop">
                  {quickDraft.kind === 'expense' ? (
                    data.members.map((m) => {
                      const active = quickDraft.participantIds.includes(m.id)
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className={'chip' + (active ? ' on' : '')}
                          onClick={() => {
                            const next = active
                              ? quickDraft.participantIds.filter((x) => x !== m.id)
                              : [...quickDraft.participantIds, m.id]
                            setQuickOverrides({ ...quickOverrides, participantIds: next, splitMode: 'equal' })
                          }}
                        >
                          {m.name}
                        </button>
                      )
                    })
                  ) : (
                    data.members
                      .filter((m) => m.id !== quickDraft.payerId)
                      .map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={'chip' + (quickDraft.otherId === m.id ? ' on' : '')}
                          onClick={() => { setQuickOverrides({ ...quickOverrides, otherId: m.id }); setActiveQuickChip(null) }}
                        >
                          {m.name}
                        </button>
                      ))
                  )}
                </div>
              )}

              {activeQuickChip === 'date' && (
                <div className="quick-pop">
                  <input
                    type="date"
                    aria-label="Chọn ngày nhanh"
                    value={quickDraft.date}
                    onChange={(e) => setQuickOverrides({ ...quickOverrides, date: e.target.value, dateExplicit: true })}
                    style={{ width: 'auto', minHeight: 32, padding: '4px 8px' }}
                  />
                </div>
              )}

              {activeQuickChip === 'cat' && (
                <div className="quick-pop">
                  <button
                    type="button"
                    className={'chip' + (!quickDraft.categoryId ? ' on' : '')}
                    onClick={() => { setQuickOverrides({ ...quickOverrides, categoryId: '' }); setActiveQuickChip(null) }}
                  >
                    Chưa phân loại
                  </button>
                  {data.categories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={'chip' + (quickDraft.categoryId === c.id ? ' on' : '')}
                      onClick={() => { setQuickOverrides({ ...quickOverrides, categoryId: c.id }); setActiveQuickChip(null) }}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}

              {quickDraft.ready && quickDraft.amount !== null ? (
                <div className="row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
                  <div className="muted" style={{ flex: 1 }}>
                    {quickDraft.note ? `Ghi chú: ${quickDraft.note}` : 'Sẵn sàng lưu'}
                  </div>
                  <div className="row">
                    <button type="button" className="btn sm" onClick={applyQuickDraft}>Điền form</button>
                    <button type="button" className="btn sm primary" disabled={busy} onClick={() => void saveQuickDirectly()}>
                      Lưu ngay
                    </button>
                  </div>
                </div>
              ) : (
                <div className="err" style={{ margin: 0 }}>{quickDraft.reason}</div>
              )}
            </div>
          )}

          {/* Multi-line Batch Mode */}
          {isBatch && (
            <div className="quick-preview" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="seg">
                <button type="button" className={batchMode === 'txs' ? 'on' : ''} onClick={() => setBatchMode('txs')}>
                  Nhiều giao dịch ({batchTxs.length})
                </button>
                <button type="button" className={batchMode === 'items' ? 'on' : ''} onClick={() => setBatchMode('items')}>
                  Nhiều món (1 bill)
                </button>
              </div>

              {batchMode === 'txs' ? (
                <>
                  <div style={{ display: 'grid', gap: 4, maxHeight: 220, overflowY: 'auto' }}>
                    {batchTxs.map((line) => (
                      <label key={line.lineIndex} className="batch-row">
                        <input
                          type="checkbox"
                          disabled={!line.draft.ready}
                          checked={!!batchChecked[line.lineIndex] && line.draft.ready}
                          onChange={(e) => setBatchChecked({ ...batchChecked, [line.lineIndex]: e.target.checked })}
                          style={{ width: 'auto', minHeight: 0 }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          {line.draft.ready && line.draft.amount !== null ? (
                            <div style={{ fontSize: 13 }}>
                              <b>{name(line.draft.payerId)}</b> · <b className="pos">{formatVnd(line.draft.amount)}</b>
                              {line.draft.note ? ` · ${line.draft.note}` : ''}
                              <span className="muted"> ({line.draft.date})</span>
                            </div>
                          ) : (
                            <div style={{ fontSize: 12 }}>
                              <span className="muted">{line.raw}</span>
                              <div className="err" style={{ margin: 0 }}>{line.draft.reason}</div>
                            </div>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn sm primary"
                      disabled={busy || batchTxs.filter((l) => batchChecked[l.lineIndex] && l.draft.ready).length === 0}
                      onClick={() => void saveBatchTxs()}
                    >
                      {busy ? 'Đang lưu…' : `Lưu ${batchTxs.filter((l) => batchChecked[l.lineIndex] && l.draft.ready).length} giao dịch`}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: 'grid', gap: 4, maxHeight: 220, overflowY: 'auto' }}>
                    {batchItems.map((line) => (
                      <label key={line.lineIndex} className="batch-row">
                        <input
                          type="checkbox"
                          disabled={!line.ready}
                          checked={!!batchChecked[line.lineIndex] && line.ready}
                          onChange={(e) => setBatchChecked({ ...batchChecked, [line.lineIndex]: e.target.checked })}
                          style={{ width: 'auto', minHeight: 0 }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          {line.ready && line.amount !== null ? (
                            <div style={{ fontSize: 13 }}>
                              <b>{line.name}</b> · <b className="pos">{formatVnd(line.amount)}</b>
                              <span className="muted"> · {line.memberIds.length} người</span>
                            </div>
                          ) : (
                            <div style={{ fontSize: 12 }}>
                              <span className="muted">{line.raw}</span>
                              <div className="err" style={{ margin: 0 }}>{line.reason}</div>
                            </div>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn sm primary"
                      disabled={batchItems.filter((l) => batchChecked[l.lineIndex] && l.ready).length === 0}
                      onClick={applyBatchItemsToForm}
                    >
                      Đổ {batchItems.filter((l) => batchChecked[l.lineIndex] && l.ready).length} món vào Chia theo món
                    </button>
                  </div>
                </>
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
          <label htmlFor="amt">Số tiền (VNĐ — hỗ trợ 150k, 1.5tr hoặc 45k*3 + 20k)</label>
          <input
            ref={amtRef}
            id="amt"
            inputMode="text"
            autoFocus={!prefill}
            placeholder="150.000 hoặc 45k*3 + 20k"
            value={amount}
            onChange={(e) => setAmount(formatVndInput(e.target.value))}
          />
          {total !== null && /[a-zA-Z+\-*/()×÷]/.test(amount) && (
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
