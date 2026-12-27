import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { EdgeRef, NettingCycle, NettingExplanation } from '../lib/debts'
import { formatVnd } from '../lib/money'
import type { Member } from '../types'

export interface HighlightMeta {
  label: string
  kind: 'cycle' | 'bridge'
}

interface Props {
  explanation: NettingExplanation
  members: Member[]
  readOnly?: boolean
  onHighlightEdges: (edges: EdgeRef[] | null, meta?: HighlightMeta | null) => void
  onCancelCycle?: (cycle: NettingCycle) => void
}

export default function NettingPanel({
  explanation,
  members,
  readOnly,
  onHighlightEdges,
  onCancelCycle,
}: Props) {
  const [open, setOpen] = useState(false)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [playIdx, setPlayIdx] = useState(0)
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? '?'

  const hasAnyStep =
    explanation.pairwiseSteps.length > 0 ||
    explanation.cycles.length > 0 ||
    explanation.bridges.length > 0

  const playableSteps = useMemo(() => {
    const out: { key: string; edges: EdgeRef[]; meta: HighlightMeta }[] = []
    for (const c of explanation.cycles) {
      out.push({
        key: `c-${c.index}`,
        edges: c.edges,
        meta: {
          kind: 'cycle',
          label: `Vòng #${c.index}: ${c.path.map(name).join(' → ')} (−${formatVnd(c.amount)}/cạnh)`,
        },
      })
    }
    for (const b of explanation.bridges) {
      out.push({
        key: `b-${b.index}`,
        edges: [...b.edgesBefore, b.edgeAfter],
        meta: {
          kind: 'bridge',
          label: `Bắc cầu #${b.index}: ${name(b.from)} → ${name(b.to)} qua ${name(b.via)} (${formatVnd(b.amount)})`,
        },
      })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [explanation.cycles, explanation.bridges, members])

  useEffect(() => {
    if (!playing || playableSteps.length === 0) return
    const step = playableSteps[playIdx % playableSteps.length]
    setActiveKey(step.key)
    onHighlightEdges(step.edges, step.meta)

    const timer = setInterval(() => {
      setPlayIdx((prev) => (prev + 1) % playableSteps.length)
    }, 2200)
    return () => clearInterval(timer)
  }, [playing, playIdx, playableSteps, onHighlightEdges])

  useEffect(() => {
    if (playableSteps.length === 0 && playing) {
      setPlaying(false)
      setActiveKey(null)
      onHighlightEdges(null, null)
    }
  }, [playableSteps.length, playing, onHighlightEdges])

  if (!hasAnyStep && explanation.savedAmount === 0) return null

  const toggleHighlight = (key: string, edges: EdgeRef[], meta: HighlightMeta) => {
    setPlaying(false)
    if (activeKey === key) {
      setActiveKey(null)
      onHighlightEdges(null, null)
    } else {
      setActiveKey(key)
      onHighlightEdges(edges, meta)
    }
  }

  const jumpToStep = (idx: number) => {
    if (playableSteps.length === 0) return
    const normalized = ((idx % playableSteps.length) + playableSteps.length) % playableSteps.length
    setPlaying(false)
    setPlayIdx(normalized)
    const step = playableSteps[normalized]
    setActiveKey(step.key)
    onHighlightEdges(step.edges, step.meta)
  }

  const stopPlayback = () => {
    setPlaying(false)
    setActiveKey(null)
    onHighlightEdges(null, null)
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
            stopPlayback()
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

          {playableSteps.length > 0 && (
            <div className="step-controls">
              <button
                type="button"
                className={'btn sm' + (playing ? ' primary' : '')}
                onClick={() => {
                  if (playing) {
                    setPlaying(false)
                  } else {
                    setPlayIdx(0)
                    setPlaying(true)
                  }
                }}
              >
                {playing ? <><Pause size={13} />Tạm dừng</> : <><Play size={13} />Phát từng bước ({playableSteps.length})</>}
              </button>
              <button type="button" className="btn sm" onClick={() => jumpToStep(playIdx - 1)} aria-label="Bước trước">
                <ChevronLeft size={14} />
              </button>
              <button type="button" className="btn sm" onClick={() => jumpToStep(playIdx + 1)} aria-label="Bước tiếp">
                <ChevronRight size={14} />
              </button>
              {activeKey && (
                <button type="button" className="btn sm" onClick={stopPlayback} title="Tắt minh họa">
                  <RotateCcw size={13} />
                </button>
              )}
            </div>
          )}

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
              <div className="muted" style={{ marginBottom: 4 }}>Bấm hoặc phát từng bước để xem trên đồ thị:</div>
              {explanation.cycles.map((c) => {
                const key = `c-${c.index}`
                const meta: HighlightMeta = {
                  kind: 'cycle',
                  label: `Vòng #${c.index}: ${c.path.map(name).join(' → ')} (−${formatVnd(c.amount)}/cạnh)`,
                }
                return (
                  <div
                    key={key}
                    className={'netting-step' + (activeKey === key ? ' active' : '')}
                    onMouseEnter={() => !playing && onHighlightEdges(c.edges, meta)}
                    onMouseLeave={() => !playing && activeKey !== key && onHighlightEdges(null, null)}
                    onClick={() => toggleHighlight(key, c.edges, meta)}
                  >
                    <div className="cycle-actions">
                      <div style={{ flex: 1 }}>
                        <span className="badge amber" style={{ marginRight: 6 }}>Vòng #{c.index}</span>
                        {c.path.map(name).join(' → ')}: mỗi cạnh giảm {formatVnd(c.amount)} ({c.edgeCount} cạnh = −{formatVnd(c.flowSaved)})
                      </div>
                      {!readOnly && onCancelCycle && (
                        <button
                          type="button"
                          className="btn sm primary"
                          onClick={(e) => {
                            e.stopPropagation()
                            onCancelCycle(c)
                          }}
                        >
                          <CheckCircle2 size={13} />Chốt xóa vòng 0đ
                        </button>
                      )}
                    </div>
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
              <div className="muted" style={{ marginBottom: 4 }}>Bấm hoặc phát từng bước để xem đường nối trên đồ thị:</div>
              {explanation.bridges.map((b) => {
                const key = `b-${b.index}`
                const edges = [...b.edgesBefore, b.edgeAfter]
                const meta: HighlightMeta = {
                  kind: 'bridge',
                  label: `Bắc cầu #${b.index}: ${name(b.from)} → ${name(b.to)} qua ${name(b.via)} (${formatVnd(b.amount)})`,
                }
                return (
                  <div
                    key={key}
                    className={'netting-step' + (activeKey === key ? ' active' : '')}
                    onMouseEnter={() => !playing && onHighlightEdges(edges, meta)}
                    onMouseLeave={() => !playing && activeKey !== key && onHighlightEdges(null, null)}
                    onClick={() => toggleHighlight(key, edges, meta)}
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
