import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { EdgeRef, NettingExplanation } from '../lib/debts'
import { formatVnd } from '../lib/money'
import type { Member } from '../types'

interface Props {
  explanation: NettingExplanation
  members: Member[]
  onHighlightEdges: (edges: EdgeRef[] | null) => void
}

export default function NettingPanel({ explanation, members, onHighlightEdges }: Props) {
  const [open, setOpen] = useState(false)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? '?'

  const hasAnyStep =
    explanation.pairwiseSteps.length > 0 ||
    explanation.cycles.length > 0 ||
    explanation.bridges.length > 0

  if (!hasAnyStep && explanation.savedAmount === 0) return null

  const toggleHighlight = (key: string, edges: EdgeRef[]) => {
    if (activeKey === key) {
      setActiveKey(null)
      onHighlightEdges(null)
    } else {
      setActiveKey(key)
      onHighlightEdges(edges)
    }
  }

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <button
        type="button"
        className="bal btn"
        style={{ padding: 0, border: 0, background: 'transparent', minHeight: 0 }}
        onClick={() => {
          const next = !open
          setOpen(next)
          if (!next) {
            setActiveKey(null)
            onHighlightEdges(null)
          }
        }}
        aria-expanded={open}
      >
        <span>
          <b>Giải thích bù trừ</b>{' '}
          <span className="muted">(giảm {formatVnd(explanation.savedAmount)}, {explanation.savedTransfers} lượt chuyển)</span>
        </span>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>

      {open && (
        <div style={{ marginTop: 10, fontSize: 13 }}>
          <div className="card" style={{ background: 'var(--bg)', marginBottom: 8 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Tổng nợ gốc ({explanation.rawArrows.length} khoản)</span>
              <b>{formatVnd(explanation.rawTotal)}</b>
            </div>
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
              <span className="muted">Sau bù trừ 2 chiều ({explanation.pairwiseArrows.length} cặp)</span>
              <b>{formatVnd(explanation.pairwiseTotal)}</b>
            </div>
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
              <span className="muted">Sau tối giản toàn nhóm ({explanation.netArrows.length} lượt)</span>
              <b className="pos">{formatVnd(explanation.netTotal)}</b>
            </div>
          </div>

          {explanation.pairwiseSteps.length > 0 && (
            <div className="netting-layer">
              <div style={{ fontWeight: 600, marginBottom: 4 }}>
                Tầng 1 — Bù trừ 2 chiều trực tiếp (−{formatVnd(explanation.stage1FlowSaved)})
              </div>
              {explanation.pairwiseSteps.map((p, idx) => (
                <div key={idx} style={{ padding: '4px 0' }}>
                  <span>
                    {name(p.a)} ↔ {name(p.b)}: đối trừ {formatVnd(p.cancelled)}/chiều
                    {p.netAmount > 0
                      ? ` → còn ${name(p.netFrom)} nợ ${name(p.netTo)} ${formatVnd(p.netAmount)}`
                      : ' → hết nợ'}
                  </span>
                  {p.overpaymentAmount && p.overpaymentAmount > 0 && (
                    <div className="muted">Có trả dư {formatVnd(p.overpaymentAmount)} làm đảo chiều nợ.</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {explanation.cycles.length > 0 && (
            <div className="netting-layer">
              <div style={{ fontWeight: 600, marginBottom: 4 }}>
                Tầng 2 — Triệt tiêu vòng nợ (−{formatVnd(explanation.stage2FlowSaved)})
              </div>
              <div className="muted" style={{ marginBottom: 4 }}>Bấm hoặc rê vào vòng để xem trên đồ thị:</div>
              {explanation.cycles.map((c) => {
                const key = `c-${c.index}`
                return (
                  <div
                    key={key}
                    className={'netting-step' + (activeKey === key ? ' active' : '')}
                    onMouseEnter={() => onHighlightEdges(c.edges)}
                    onMouseLeave={() => activeKey !== key && onHighlightEdges(null)}
                    onClick={() => toggleHighlight(key, c.edges)}
                  >
                    <span className="badge amber" style={{ marginRight: 6 }}>Vòng #{c.index}</span>
                    {c.path.map(name).join(' → ')}: mỗi cạnh giảm {formatVnd(c.amount)} ({c.edgeCount} cạnh = −{formatVnd(c.flowSaved)})
                  </div>
                )
              })}
            </div>
          )}

          {explanation.bridges.length > 0 && (
            <div className="netting-layer">
              <div style={{ fontWeight: 600, marginBottom: 4 }}>
                Tầng 3 — Điều chuyển bắc cầu (−{formatVnd(explanation.stage3FlowSaved)})
              </div>
              <div className="muted" style={{ marginBottom: 4 }}>Bấm hoặc rê vào bước để xem đường nối trên đồ thị:</div>
              {explanation.bridges.map((b) => {
                const key = `b-${b.index}`
                const edges = [...b.edgesBefore, b.edgeAfter]
                return (
                  <div
                    key={key}
                    className={'netting-step' + (activeKey === key ? ' active' : '')}
                    onMouseEnter={() => onHighlightEdges(edges)}
                    onMouseLeave={() => activeKey !== key && onHighlightEdges(null)}
                    onClick={() => toggleHighlight(key, edges)}
                  >
                    <span className="badge amber" style={{ marginRight: 6 }}>Bước #{b.index}</span>
                    Qua <b>{name(b.via)}</b>: thay vì {name(b.from)} → {name(b.via)} → {name(b.to)},{' '}
                    <b>{name(b.from)}</b> chuyển thẳng cho <b>{name(b.to)}</b> {formatVnd(b.amount)}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
