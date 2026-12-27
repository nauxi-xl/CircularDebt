import { Filter, X } from 'lucide-react'
import { useState } from 'react'
import { countAdvancedFilters, EMPTY_FILTER, type TxFilter } from '../lib/filter'
import type { Category, Member, TxKind } from '../types'

interface Props {
  months: string[]
  members: Member[]
  categories: Category[]
  value: TxFilter
  onChange: (f: TxFilter) => void
}

export default function TxFilterBar({ months, members, categories, value, onChange }: Props) {
  const [showAdv, setShowAdv] = useState(false)
  const advCount = countAdvancedFilters(value)
  const active = !!(value.month || value.query.trim() || advCount > 0)
  const parents = categories.filter((c) => !c.parentId)

  return (
    <div className="fbar-wrap">
      <div className="fbar-main">
        <select aria-label="Lọc theo tháng" value={value.month} onChange={(e) => onChange({ ...value, month: e.target.value })}>
          <option value="">Tất cả tháng</option>
          {months.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input
          aria-label="Tìm theo ghi chú"
          placeholder="Tìm ghi chú…"
          value={value.query}
          onChange={(e) => onChange({ ...value, query: e.target.value })}
        />
        <button
          type="button"
          className={'btn sm' + (advCount > 0 ? ' primary' : '')}
          onClick={() => setShowAdv(!showAdv)}
          aria-expanded={showAdv}
        >
          <Filter size={14} />Lọc nâng cao{advCount > 0 ? ` (${advCount})` : ''}
        </button>
        {active && (
          <button type="button" className="btn sm" onClick={() => onChange(EMPTY_FILTER)}>
            <X size={14} />Xóa lọc
          </button>
        )}
      </div>

      {showAdv && (
        <div className="fbar-adv">
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="flt-member">Thành viên</label>
            <select id="flt-member" value={value.memberId} onChange={(e) => onChange({ ...value, memberId: e.target.value })}>
              <option value="">Tất cả thành viên</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="flt-kind">Loại giao dịch</label>
            <select id="flt-kind" value={value.kind} onChange={(e) => onChange({ ...value, kind: e.target.value as '' | TxKind })}>
              <option value="">Tất cả loại</option>
              <option value="expense">Chi chung</option>
              <option value="loan">Cho mượn</option>
              <option value="repayment">Trả nợ</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="flt-cat">Loại chi</label>
            <select id="flt-cat" value={value.categoryId} onChange={(e) => onChange({ ...value, categoryId: e.target.value })}>
              <option value="">Tất cả loại chi</option>
              <option value="__none__">Chưa phân loại</option>
              {parents.map((p) => (
                <optgroup key={p.id} label={p.name}>
                  <option value={p.id}>{p.name}</option>
                  {categories.filter((c) => c.parentId === p.id).map((c) => (
                    <option key={c.id} value={c.id}>{p.name} › {c.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="flt-from">Từ ngày</label>
            <input id="flt-from" type="date" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="flt-to">Đến ngày</label>
            <input id="flt-to" type="date" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} />
          </div>
        </div>
      )}
    </div>
  )
}
