import { useRef } from 'react'
import { getInitials, memberColor } from '../lib/avatar'
import type { EdgeRef } from '../lib/debts'
import { layoutArrows } from '../lib/graphLayout'
import { formatVndCompact } from '../lib/money'
import type { Arrow, Member } from '../types'

type P = { x: number; y: number }
export type GraphView = { x: number; y: number; scale: number }
export const DEFAULT_VIEW: GraphView = { x: 0, y: 0, scale: 1 }
export const GRAPH_SIZE = 400
const R = 24

export function defaultPositions(members: Member[]): Record<string, P> {
  const out: Record<string, P> = {}
  const radius = members.length > 8 ? 132 : 120
  members.forEach((m, i) => {
    const a = (2 * Math.PI * i) / Math.max(1, members.length) - Math.PI / 2
    out[m.id] = { x: GRAPH_SIZE / 2 + radius * Math.cos(a), y: GRAPH_SIZE / 2 + radius * Math.sin(a) }
  })
  return out
}

export function computeFitView(members: Member[], positions: Record<string, P>): GraphView {
  if (members.length === 0) return DEFAULT_VIEW
  const pts = members.map((m) => positions[m.id] ?? { x: GRAPH_SIZE / 2, y: GRAPH_SIZE / 2 })
  const minX = Math.min(...pts.map((p) => p.x)) - R - 24
  const maxX = Math.max(...pts.map((p) => p.x)) + R + 24
  const minY = Math.min(...pts.map((p) => p.y)) - R - 20
  const maxY = Math.max(...pts.map((p) => p.y)) + R + 34
  const bw = Math.max(120, maxX - minX)
  const bh = Math.max(120, maxY - minY)
  const scale = Math.min(2.2, Math.max(0.5, GRAPH_SIZE / Math.max(bw, bh)))
  const vw = GRAPH_SIZE / scale
  const vh = GRAPH_SIZE / scale
  return {
    x: (minX + maxX) / 2 - vw / 2,
    y: (minY + maxY) / 2 - vh / 2,
    scale,
  }
}

interface Props {
  members: Member[]
  arrows: Arrow[]
  balances: Record<string, number>
  selected: string | null
  selectedArrow: Arrow | null
  highlightedEdges?: EdgeRef[] | null
  egoMemberId?: string | null
  activeStepBanner?: string | null
  onSelectMember: (id: string | null) => void
  onSelectArrow: (a: Arrow) => void
  positions: Record<string, P>
  onMove: (id: string, p: P) => void
  view: GraphView
  onViewChange: (v: GraphView) => void
}

export default function DebtGraph({
  members,
  arrows,
  balances,
  selected,
  selectedArrow,
  highlightedEdges,
  egoMemberId,
  activeStepBanner,
  onSelectMember,
  onSelectArrow,
  positions,
  onMove,
  view,
  onViewChange,
}: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: string; moved: boolean } | null>(null)
  const pan = useRef<{ startX: number; startY: number; vx: number; vy: number; moved: boolean } | null>(null)
  const pointers = useRef<Map<number, P>>(new Map())
  const pinch = useRef<{ dist: number; scale: number; vx: number; vy: number } | null>(null)

  const max = Math.max(1, ...arrows.map((a) => a.amount))
  const pos = (id: string) => positions[id] ?? { x: GRAPH_SIZE / 2, y: GRAPH_SIZE / 2 }
  const vw = GRAPH_SIZE / view.scale
  const vh = GRAPH_SIZE / view.scale
  const laid = layoutArrows(arrows, positions, { nodeRadius: R, canvasSize: GRAPH_SIZE })

  function toLocal(e: React.PointerEvent): P {
    const pt = svg.current!.createSVGPoint()
    pt.x = e.clientX; pt.y = e.clientY
    const q = pt.matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return {
      x: Math.min(GRAPH_SIZE - R - 18, Math.max(R + 18, q.x)),
      y: Math.min(GRAPH_SIZE - R - 20, Math.max(R, q.y)),
    }
  }

  function zoomBy(factor: number) {
    const next = Math.min(2.5, Math.max(0.5, view.scale * factor))
    if (next === view.scale) return
    const nw = GRAPH_SIZE / next
    const nh = GRAPH_SIZE / next
    onViewChange({ x: view.x + (vw - nw) / 2, y: view.y + (vh - nh) / 2, scale: next })
  }

  const hasHighlight = !!(highlightedEdges && highlightedEdges.length > 0)
  const isEdgeHighlighted = (a: Arrow) =>
    hasHighlight && highlightedEdges!.some((e) => e.from === a.from && e.to === a.to)

  const isSameArrow = (a: Arrow, b: Arrow | null) =>
    !!b && a.from === b.from && a.to === b.to && a.amount === b.amount && (a.entries[0]?.txId ?? '') === (b.entries[0]?.txId ?? '')

  const shown = (a: Arrow) => {
    if (hasHighlight) return isEdgeHighlighted(a)
    if (selectedArrow) return isSameArrow(a, selectedArrow)
    if (selected) return a.from === selected || a.to === selected
    return true
  }

  const edgeColor = (a: Arrow) => {
    if (hasHighlight && isEdgeHighlighted(a)) return { stroke: 'var(--amber)', marker: 'url(#aha)' }
    if (selectedArrow && isSameArrow(a, selectedArrow)) return { stroke: 'var(--green)', marker: 'url(#ahg)' }
    if (selected) {
      if (a.from === selected) return { stroke: 'var(--red)', marker: 'url(#ahr)' }
      if (a.to === selected) return { stroke: 'var(--green)', marker: 'url(#ahg)' }
    }
    return { stroke: 'var(--muted)', marker: 'url(#ah)' }
  }

  return (
    <div className="graph-wrap">
      {activeStepBanner && (
        <div className="step-banner" role="status">{activeStepBanner}</div>
      )}
      <svg
        ref={svg}
        className="graph"
        viewBox={`${view.x} ${view.y} ${vw} ${vh}`}
        role="img"
        aria-label="Đồ thị nợ"
      onWheel={(e) => {
        e.preventDefault()
        zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15)
      }}
      onPointerDown={(e) => {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pointers.current.size === 2) {
          const [p1, p2] = [...pointers.current.values()]
          pinch.current = {
            dist: Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1,
            scale: view.scale,
            vx: view.x,
            vy: view.y,
          }
          drag.current = null
          pan.current = null
          return
        }
        if (e.target === svg.current) {
          svg.current.setPointerCapture(e.pointerId)
          pan.current = { startX: e.clientX, startY: e.clientY, vx: view.x, vy: view.y, moved: false }
        }
      }}
      onPointerMove={(e) => {
        if (pointers.current.has(e.pointerId)) {
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        }
        if (pointers.current.size === 2 && pinch.current) {
          const [p1, p2] = [...pointers.current.values()]
          const d = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1
          const next = Math.min(2.5, Math.max(0.5, pinch.current.scale * (d / pinch.current.dist)))
          const ow = GRAPH_SIZE / pinch.current.scale
          const nw = GRAPH_SIZE / next
          onViewChange({
            x: pinch.current.vx + (ow - nw) / 2,
            y: pinch.current.vy + (ow - nw) / 2,
            scale: next,
          })
          return
        }
        if (drag.current) {
          drag.current.moved = true
          onMove(drag.current.id, toLocal(e))
          return
        }
        if (pan.current && svg.current) {
          const dx = e.clientX - pan.current.startX
          const dy = e.clientY - pan.current.startY
          if (Math.hypot(dx, dy) > 3) pan.current.moved = true
          const rect = svg.current.getBoundingClientRect()
          if (rect.width > 0 && rect.height > 0) {
            onViewChange({
              ...view,
              x: pan.current.vx - dx * (vw / rect.width),
              y: pan.current.vy - dy * (vh / rect.height),
            })
          }
        }
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId)
        if (pointers.current.size < 2) pinch.current = null
        if (pan.current && e.target === svg.current && !pan.current.moved) onSelectMember(null)
        drag.current = null
        pan.current = null
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId)
        pinch.current = null
        drag.current = null
        pan.current = null
      }}
    >
      <defs>
        <marker id="ah" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto-start-reverse">
          <path d="M0 1L10 5L0 9z" fill="var(--muted)" />
        </marker>
        <marker id="ahg" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto-start-reverse">
          <path d="M0 1L10 5L0 9z" fill="var(--green)" />
        </marker>
        <marker id="ahr" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto-start-reverse">
          <path d="M0 1L10 5L0 9z" fill="var(--red)" />
        </marker>
        <marker id="aha" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto-start-reverse">
          <path d="M0 1L10 5L0 9z" fill="var(--amber)" />
        </marker>
      </defs>

      {laid.map((item) => {
        const { arrow: a, index: i, s, c, t } = item
        const { stroke, marker } = edgeColor(a)
        const isHighlighted = isEdgeHighlighted(a)
        const isSel = isSameArrow(a, selectedArrow) || isHighlighted
        return (
          <g
            key={`line-${a.from}-${a.to}-${i}-${a.entries[0]?.txId ?? ''}`}
            opacity={shown(a) ? 1 : 0.16}
            style={{ cursor: 'pointer' }}
            onClick={(e) => { e.stopPropagation(); onSelectArrow(a) }}
          >
            <path d={`M${s.x},${s.y} Q${c.x},${c.y} ${t.x},${t.y}`} fill="none" stroke="transparent" strokeWidth={20} />
            <path
              d={`M${s.x},${s.y} Q${c.x},${c.y} ${t.x},${t.y}`}
              fill="none"
              stroke={stroke}
              strokeWidth={(isSel ? 2.4 : 1.5) + 2.8 * (a.amount / max)}
              markerEnd={marker}
            />
            {isHighlighted && (
              <path
                className="edge-flow"
                d={`M${s.x},${s.y} Q${c.x},${c.y} ${t.x},${t.y}`}
                fill="none"
                stroke="var(--amber)"
                strokeWidth={3.2 + 2.2 * (a.amount / max)}
              />
            )}
          </g>
        )
      })}

      {laid.map((item) => {
        const { arrow: a, index: i, label, lx, ly, lw, lh } = item
        const isSel = isSameArrow(a, selectedArrow) || isEdgeHighlighted(a)
        const { stroke } = edgeColor(a)
        return (
          <g
            key={`lbl-${a.from}-${a.to}-${i}-${a.entries[0]?.txId ?? ''}`}
            opacity={shown(a) ? 1 : 0.16}
            style={{ cursor: 'pointer' }}
            onClick={(e) => { e.stopPropagation(); onSelectArrow(a) }}
          >
            <rect
              x={lx - lw / 2}
              y={ly - lh / 2}
              width={lw}
              height={lh}
              rx={5}
              fill="var(--bg)"
              stroke={isSel ? stroke : 'var(--line)'}
              strokeWidth={isSel ? 1.5 : 1}
            />
            <text x={lx} y={ly + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--ink)">
              {label}
            </text>
          </g>
        )
      })}

      {members.map((m) => {
        const p = pos(m.id)
        const col = memberColor(m.id)
        const bal = balances[m.id] ?? 0
        const linked = hasHighlight
          ? highlightedEdges!.some((e) => e.from === m.id || e.to === m.id)
          : !selected ||
            m.id === selected ||
            arrows.some((a) => (a.from === selected && a.to === m.id) || (a.to === selected && a.from === m.id))
        const nm = m.name.length > 12 ? m.name.slice(0, 11) + '…' : m.name
        const isMe = selected === m.id
        const isEgoCenter = egoMemberId === m.id
        return (
          <g
            key={m.id}
            className="node"
            opacity={linked ? 1 : 0.28}
            transform={`translate(${p.x},${p.y})`}
            onPointerDown={(e) => {
              e.stopPropagation()
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { id: m.id, moved: false }
            }}
            onPointerUp={(e) => {
              e.stopPropagation()
              const d = drag.current
              drag.current = null
              if (d && !d.moved) onSelectMember(selected === m.id ? null : m.id)
            }}
          >
            {isEgoCenter && (
              <circle
                r={R + 6}
                fill="none"
                stroke="var(--green)"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
            )}
            <circle
              r={R}
              fill={col.bg}
              stroke={isMe || isEgoCenter ? 'var(--green)' : col.border}
              strokeWidth={isMe || isEgoCenter ? 3.5 : 1.5}
            />
            <text textAnchor="middle" y={5} fontSize={13} fontWeight={700} fill={col.fg}>
              {getInitials(m.name)}
            </text>
            <text textAnchor="middle" y={R + 13} fontSize={11} fontWeight={isMe ? 700 : 500} fill="var(--ink)">
              {nm}
            </text>
            {bal !== 0 && (
              <text
                textAnchor="middle"
                y={R + 24}
                fontSize={10}
                fontWeight={600}
                fill={bal > 0 ? 'var(--green)' : 'var(--red)'}
              >
                {bal > 0 ? '+' : ''}{formatVndCompact(bal)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
    </div>
  )
}
