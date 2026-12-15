import { useRef } from 'react'
import { layoutArrows } from '../lib/graphLayout'
import type { Arrow, Member } from '../types'

type P = { x: number; y: number }
export type GraphView = { x: number; y: number; scale: number }
export const DEFAULT_VIEW: GraphView = { x: 0, y: 0, scale: 1 }
const W = 400, H = 400, R = 26

export function defaultPositions(members: Member[]): Record<string, P> {
  const out: Record<string, P> = {}
  members.forEach((m, i) => {
    const a = (2 * Math.PI * i) / members.length - Math.PI / 2
    out[m.id] = { x: W / 2 + 140 * Math.cos(a), y: H / 2 + 140 * Math.sin(a) }
  })
  return out
}

interface Props {
  members: Member[]; arrows: Arrow[]; selected: string | null
  onSelectMember: (id: string | null) => void; onSelectArrow: (a: Arrow) => void
  positions: Record<string, P>; onMove: (id: string, p: P) => void
  view: GraphView; onViewChange: (v: GraphView) => void
}

export default function DebtGraph({ members, arrows, selected, onSelectMember, onSelectArrow, positions, onMove, view, onViewChange }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: string; moved: boolean } | null>(null)
  const pan = useRef<{ startX: number; startY: number; vx: number; vy: number; moved: boolean } | null>(null)
  const max = Math.max(1, ...arrows.map((a) => a.amount))
  const pos = (id: string) => positions[id] ?? { x: W / 2, y: H / 2 }

  const vw = W / view.scale
  const vh = H / view.scale
  const laid = layoutArrows(arrows, positions, { nodeRadius: R, canvasSize: W })

  function toLocal(e: React.PointerEvent): P {
    const pt = svg.current!.createSVGPoint()
    pt.x = e.clientX; pt.y = e.clientY
    const q = pt.matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return { x: Math.min(W - R, Math.max(R, q.x)), y: Math.min(H - R - 14, Math.max(R, q.y)) }
  }

  function zoomBy(factor: number) {
    const next = Math.min(2.5, Math.max(0.5, view.scale * factor))
    if (next === view.scale) return
    const nw = W / next, nh = H / next
    onViewChange({ x: view.x + (vw - nw) / 2, y: view.y + (vh - nh) / 2, scale: next })
  }

  const shown = (a: Arrow) => !selected || a.from === selected || a.to === selected
  return (
    <svg ref={svg} className="graph" viewBox={`${view.x} ${view.y} ${vw} ${vh}`} role="img" aria-label="Đồ thị nợ"
      onWheel={(e) => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15) }}
      onPointerDown={(e) => {
        if (e.target === svg.current) {
          svg.current.setPointerCapture(e.pointerId)
          pan.current = { startX: e.clientX, startY: e.clientY, vx: view.x, vy: view.y, moved: false }
        }
      }}
      onPointerMove={(e) => {
        if (drag.current) { drag.current.moved = true; onMove(drag.current.id, toLocal(e)); return }
        if (pan.current && svg.current) {
          const dx = e.clientX - pan.current.startX, dy = e.clientY - pan.current.startY
          if (Math.hypot(dx, dy) > 3) pan.current.moved = true
          const rect = svg.current.getBoundingClientRect()
          if (rect.width > 0 && rect.height > 0) {
            onViewChange({ ...view, x: pan.current.vx - dx * (vw / rect.width), y: pan.current.vy - dy * (vh / rect.height) })
          }
        }
      }}
      onPointerUp={(e) => {
        if (pan.current && e.target === svg.current && !pan.current.moved) onSelectMember(null)
        drag.current = null; pan.current = null
      }}
      onPointerCancel={() => { drag.current = null; pan.current = null }}>
      <defs>
        <marker id="ah" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto-start-reverse"><path d="M0 1L10 5L0 9z" fill="var(--muted)" /></marker>
        <marker id="ahs" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto-start-reverse"><path d="M0 1L10 5L0 9z" fill="var(--green)" /></marker>
      </defs>
      {laid.map((item) => {
        const { arrow: a, index: i, s, c, t } = item
        const hot = !!selected
        return (
          <g key={`line-${a.from}-${a.to}-${i}-${a.entries[0]?.txId ?? ''}`} opacity={shown(a) ? 1 : 0.15} style={{ cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); onSelectArrow(a) }}>
            <path d={`M${s.x},${s.y} Q${c.x},${c.y} ${t.x},${t.y}`} fill="none" stroke="transparent" strokeWidth={18} />
            <path d={`M${s.x},${s.y} Q${c.x},${c.y} ${t.x},${t.y}`} fill="none" stroke={hot ? 'var(--green)' : 'var(--muted)'} strokeWidth={1.5 + 3 * (a.amount / max)} markerEnd={hot ? 'url(#ahs)' : 'url(#ah)'} />
          </g>
        )
      })}
      {laid.map((item) => {
        const { arrow: a, index: i, label, lx, ly, lw, lh } = item
        return (
          <g key={`lbl-${a.from}-${a.to}-${i}-${a.entries[0]?.txId ?? ''}`} opacity={shown(a) ? 1 : 0.15} style={{ cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); onSelectArrow(a) }}>
            <rect x={lx - lw / 2} y={ly - lh / 2} width={lw} height={lh} rx={4} fill="var(--bg)" stroke="var(--line)" />
            <text x={lx} y={ly + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--ink)">{label}</text>
          </g>
        )
      })}
      {members.map((m) => {
        const p = pos(m.id)
        const linked = !selected || m.id === selected || arrows.some((a) => (a.from === selected && a.to === m.id) || (a.to === selected && a.from === m.id))
        const nm = m.name.length > 12 ? m.name.slice(0, 11) + '…' : m.name
        return (
          <g key={m.id} className="node" opacity={linked ? 1 : 0.3} transform={`translate(${p.x},${p.y})`}
            onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { id: m.id, moved: false } }}
            onPointerUp={(e) => { e.stopPropagation(); const d = drag.current; drag.current = null; if (d && !d.moved) onSelectMember(selected === m.id ? null : m.id) }}>
            <circle r={R} fill="var(--card)" stroke={selected === m.id ? 'var(--green)' : 'var(--muted)'} strokeWidth={selected === m.id ? 4 : 1.5} />
            <text textAnchor="middle" y={5} fontSize={15} fontWeight={700} fill="var(--ink)">{m.name.slice(0, 1).toUpperCase()}</text>
            <text textAnchor="middle" y={R + 14} fontSize={12} fill="var(--ink)">{nm}</text>
          </g>
        )
      })}
    </svg>
  )
}
