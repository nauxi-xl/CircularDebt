import type { Arrow } from '../types'
import { formatVnd } from './money'

export type Point = { x: number; y: number }

export interface ArrowLayout {
  arrow: Arrow
  index: number
  s: Point
  c: Point
  t: Point
  label: string
  lx: number
  ly: number
  lw: number
  lh: number
}

function quadPoint(s: Point, c: Point, t: Point, u: number): Point {
  const m = 1 - u
  return {
    x: m * m * s.x + 2 * m * u * c.x + u * u * t.x,
    y: m * m * s.y + 2 * m * u * c.y + u * u * t.y,
  }
}

function quadNormal(s: Point, c: Point, t: Point, u: number): Point {
  const tx = 2 * (1 - u) * (c.x - s.x) + 2 * u * (t.x - c.x)
  const ty = 2 * (1 - u) * (c.y - s.y) + 2 * u * (t.y - c.y)
  const len = Math.hypot(tx, ty) || 1
  return { x: -ty / len, y: tx / len }
}

function overlapArea(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number, pad: number): number {
  const ox = Math.max(0, (aw + bw) / 2 + pad - Math.abs(ax - bx))
  const oy = Math.max(0, (ah + bh) / 2 + pad - Math.abs(ay - by))
  return ox * oy
}

export function layoutArrows(
  arrows: Arrow[],
  positions: Record<string, Point>,
  opts?: { nodeRadius?: number; canvasSize?: number }
): ArrowLayout[] {
  const R = opts?.nodeRadius ?? 26
  const W = opts?.canvasSize ?? 400
  const pos = (id: string) => positions[id] ?? { x: W / 2, y: W / 2 }
  const nodePts = Object.values(positions)

  const groups = new Map<string, Arrow[]>()
  for (const a of arrows) {
    const k = [a.from, a.to].sort().join('|')
    groups.set(k, [...(groups.get(k) ?? []), a])
  }

  const raw: Omit<ArrowLayout, 'lx' | 'ly'>[] = []
  for (const list of groups.values()) {
    list.forEach((a, i) => {
      const [lo, hi] = [a.from, a.to].sort()
      const p1 = pos(a.from), p2 = pos(a.to), l = pos(lo), h = pos(hi)
      const dx = h.x - l.x, dy = h.y - l.y, len = Math.hypot(dx, dy) || 1
      const off = (i - (list.length - 1) / 2) * 68
      const c = { x: (p1.x + p2.x) / 2 - (dy / len) * off, y: (p1.y + p2.y) / 2 + (dx / len) * off }
      const trim = (from: Point, r: number): Point => {
        const vx = c.x - from.x, vy = c.y - from.y, v = Math.hypot(vx, vy) || 1
        return { x: from.x + (vx / v) * r, y: from.y + (vy / v) * r }
      }
      const label = formatVnd(a.amount)
      raw.push({
        arrow: a,
        index: i,
        s: trim(p1, R + 2),
        c,
        t: trim(p2, R + 9),
        label,
        lw: label.length * 6.8 + 14,
        lh: 20,
      })
    })
  }

  const placed: ArrowLayout[] = []
  const candidates: [number, number][] = [
    ...[0.5, 0.36, 0.64, 0.28, 0.72, 0.22, 0.78].map((u): [number, number] => [u, 0]),
    ...[24, -24, 44, -44].flatMap((nOff) => [0.5, 0.36, 0.64].map((u): [number, number] => [u, nOff])),
  ]

  for (const item of raw) {
    let bestX = (item.s.x + 2 * item.c.x + item.t.x) / 4
    let bestY = (item.s.y + 2 * item.c.y + item.t.y) / 4
    let bestScore = Infinity

    for (const [u, nOff] of candidates) {
      const pt = quadPoint(item.s, item.c, item.t, u)
      const n = nOff === 0 ? { x: 0, y: 0 } : quadNormal(item.s, item.c, item.t, u)
      const cx = pt.x + n.x * nOff
      const cy = pt.y + n.y * nOff

      let penalty = 0
      for (const p of placed) {
        penalty += overlapArea(cx, cy, item.lw, item.lh, p.lx, p.ly, p.lw, p.lh, 4) * 10
      }
      for (const np of nodePts) {
        const dx = Math.max(0, Math.abs(cx - np.x) - item.lw / 2)
        const dy = Math.max(0, Math.abs(cy - np.y) - item.lh / 2)
        const dist = Math.hypot(dx, dy)
        if (dist < R + 10) penalty += (R + 10 - dist) * 500
      }
      if (cx - item.lw / 2 < 2 || cx + item.lw / 2 > W - 2 || cy - item.lh / 2 < 2 || cy + item.lh / 2 > W - 2) {
        penalty += 500
      }
      const tie = Math.abs(u - 0.5) * 20 + Math.abs(nOff) * 0.5
      const score = penalty + tie
      if (score < bestScore) {
        bestScore = score
        bestX = cx
        bestY = cy
      }
      if (penalty === 0) break
    }

    placed.push({ ...item, lx: bestX, ly: bestY })
  }

  return placed
}
