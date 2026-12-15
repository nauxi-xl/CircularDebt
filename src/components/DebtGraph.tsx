import { useRef } from 'react'
import { formatVnd } from '../lib/money'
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

  const groups = new Map<string, Arrow[]>()
  for (const a of arrows) {
    const k = [a.from, a.to].sort().join('|')
    groups.set(k, [...(groups.get(k) ?? []), a])
  }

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
        <marker id="ah" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="var(--muted)" /></marker>
        <marker id="ahs" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="var(--green)" /></marker>
      </defs>
      {[...groups.values()].flatMap((list) => list.map((a, i) => {
        const [lo, hi] = [a.from, a.to].sort()
        const p1 = pos(a.from), p2 = pos(a.to), l = pos(lo), h = pos(hi)
        const dx = h.x - l.x, dy = h.y - l.y, len = Math.hypot(dx, dy) || 1
        const off = (i - (list.length - 1) / 2) * 56
        const c = { x: (p1.x + p2.x) / 2 - (dy / len) * off, y: (p1.y + p2.y) / 2 + (dx / len) * off }
        const trim = (from: P, r: number) => { const vx = c.x - from.x, vy = c.y - from.y, v = Math.hypot(vx, vy) || 1; return { x: from.x + (vx / v) * r, y: from.y + (vy / v) * r } }
        const s = trim(p1, R + 2)
        const t = trim(p2, R + 7)
        const m = { x: 0.25 * s.x + 0.5 * c.x + 0.25 * t.x, y: 0.25 * s.y + 0.5 * c.y + 0.25 * t.y }
        const label = formatVnd(a.amount)
        const w = label.length * 6.6 + 12
        const hot = !!selected
        return (
          <g key={a.from + a.to + i + a.entries[0].txId} opacity={shown(a) ? 1 : 0.15} style={{ cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); onSelectArrow(a) }}>
            <path d={`M${s.x},${s.y} Q${c.x},${c.y} ${t.x},${t.y}`} fill="none" stroke="transparent" strokeWidth={18} />
            <path d={`M${s.x},${s.y} Q${c.x},${c.y} ${t.x},${t.y}`} fill="none" stroke={hot ? 'var(--green)' : 'var(--muted)'} strokeWidth={1.5 + 3 * (a.amount / max)} markerEnd={hot ? 'url(#ahs)' : 'url(#ah)'} />
            <rect x={m.x - w / 2} y={m.y - 10} width={w} height={20} rx={4} fill="var(--bg)" stroke="var(--line)" />
            <text x={m.x} y={m.y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--ink)">{label}</text>
          </g>
        )
      }))}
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
