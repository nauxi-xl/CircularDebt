import { EMPTY_FILTER, type TxFilter } from '../lib/filter'

interface Props {
  months: string[]
  value: TxFilter
  onChange: (f: TxFilter) => void
}

export default function TxFilterBar({ months, value, onChange }: Props) {
  const active = !!(value.month || value.from || value.to || value.query.trim())
  return (
    <div className="fbar">
      <select aria-label="Lọc theo tháng" value={value.month} onChange={(e) => onChange({ ...value, month: e.target.value })}>
        <option value="">Tất cả tháng</option>
        {months.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <input type="date" aria-label="Từ ngày" title="Từ ngày" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} />
      <input type="date" aria-label="Đến ngày" title="Đến ngày" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} />
      <input aria-label="Tìm theo ghi chú" placeholder="Tìm ghi chú…" value={value.query} onChange={(e) => onChange({ ...value, query: e.target.value })} />
      {active && <button type="button" className="btn" onClick={() => onChange(EMPTY_FILTER)}>Xóa lọc</button>}
    </div>
  )
}
