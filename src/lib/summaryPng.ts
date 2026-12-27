import { getInitials, memberColor } from './avatar'
import { layoutArrows } from './graphLayout'
import { formatVnd, formatVndCompact } from './money'
import type { Arrow, DebtMode, Member } from '../types'

const MODE_LABELS: Record<DebtMode, string> = {
  raw: 'Từng khoản gốc',
  pairwise: 'Bù trừ từng cặp',
  minimal: 'Tối giản toàn nhóm',
}

interface SummaryPngOptions {
  groupName: string
  mode: DebtMode
  filterLabel?: string
  members: Member[]
  arrows: Arrow[]
  balances: Record<string, number>
  positions: Record<string, { x: number; y: number }>
  theme: 'light' | 'dark'
}

export function renderSummaryPng(opts: SummaryPngOptions): string {
  const { groupName, mode, filterLabel, members, arrows, balances, positions, theme } = opts
  const dark = theme === 'dark'

  const palette = dark
    ? {
        bg: '#0b0f14',
        card: '#131922',
        ink: '#f1f5f9',
        muted: '#94a3b8',
        line: '#26303d',
        green: '#4ade80',
        red: '#f87171',
        amber: '#fbbf24',
      }
    : {
        bg: '#ffffff',
        card: '#f8fafc',
        ink: '#0f172a',
        muted: '#64748b',
        line: '#e2e8f0',
        green: '#16a34a',
        red: '#dc2626',
        amber: '#d97706',
      }

  const W = 840
  const pad = 32
  const graphSize = 380
  const arrowRows = Math.max(1, arrows.length)
  const balCols = 2
  const balRows = Math.ceil(members.length / balCols)

  const headerH = 96
  const graphH = graphSize + 24
  const arrowsH = 44 + arrowRows * 40 + 16
  const balH = 44 + balRows * 46 + 16
  const footerH = 42
  const H = pad + headerH + graphH + arrowsH + balH + footerH + pad

  const canvas = document.createElement('canvas')
  const dpr = 2
  canvas.width = W * dpr
  canvas.height = H * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Không khởi tạo được Canvas để xuất ảnh.')

  ctx.scale(dpr, dpr)

  // Background
  ctx.fillStyle = palette.bg
  ctx.fillRect(0, 0, W, H)

  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '?'
  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

  // Header
  let y = pad
  ctx.fillStyle = palette.ink
  ctx.font = `700 26px ${font}`
  ctx.fillText(groupName || 'CircularDebt', pad, y + 26)

  ctx.fillStyle = palette.muted
  ctx.font = `500 14px ${font}`
  const metaParts = [MODE_LABELS[mode]]
  if (filterLabel) metaParts.push(filterLabel)
  metaParts.push(new Date().toLocaleDateString('vi-VN'))
  ctx.fillText(metaParts.join('  ·  '), pad, y + 52)

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(pad, y + 72)
  ctx.lineTo(W - pad, y + 72)
  ctx.stroke()

  y += headerH

  // Graph Card
  const graphX = (W - graphSize) / 2
  ctx.fillStyle = palette.card
  roundRect(ctx, pad, y, W - pad * 2, graphSize, 12)
  ctx.fill()
  ctx.strokeStyle = palette.line
  ctx.stroke()

  const scale = graphSize / 400
  const laid = layoutArrows(arrows, positions, { nodeRadius: 24, canvasSize: 400 })
  const maxAmt = Math.max(1, ...arrows.map((a) => a.amount))

  // Draw edges
  for (const l of laid) {
    const x1 = graphX + l.s.x * scale
    const y1 = y + l.s.y * scale
    const x2 = graphX + l.t.x * scale
    const y2 = y + l.t.y * scale
    const cx = graphX + l.c.x * scale
    const cy = y + l.c.y * scale
    const lx = graphX + l.lx * scale
    const ly = y + l.ly * scale

    const strokeColor = l.arrow.isIndirect ? palette.amber : palette.muted
    ctx.strokeStyle = strokeColor
    ctx.lineWidth = 1.5 + (l.arrow.amount / maxAmt) * 2.5
    if (l.arrow.isIndirect) ctx.setLineDash([6, 4])
    else ctx.setLineDash([])

    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.quadraticCurveTo(cx, cy, x2, y2)
    ctx.stroke()
    ctx.setLineDash([])

    // Arrowhead
    const angle = Math.atan2(y2 - cy, x2 - cx)
    const headLen = 9
    ctx.fillStyle = strokeColor
    ctx.beginPath()
    ctx.moveTo(x2, y2)
    ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6))
    ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6))
    ctx.closePath()
    ctx.fill()

    // Amount pill
    const lbl = formatVndCompact(l.arrow.amount)
    ctx.font = `600 12px ${font}`
    const tw = ctx.measureText(lbl).width + 12
    ctx.fillStyle = palette.bg
    roundRect(ctx, lx - tw / 2, ly - 10, tw, 20, 6)
    ctx.fill()
    ctx.strokeStyle = palette.line
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = palette.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(lbl, lx, ly)
  }

  // Draw nodes
  for (const m of members) {
    const p = positions[m.id] ?? { x: 200, y: 200 }
    const nx = graphX + p.x * scale
    const ny = y + p.y * scale
    const col = memberColor(m.id)

    ctx.beginPath()
    ctx.arc(nx, ny, 22 * scale, 0, Math.PI * 2)
    ctx.fillStyle = col.bg
    ctx.fill()
    ctx.strokeStyle = palette.line
    ctx.lineWidth = 1.5
    ctx.stroke()

    ctx.fillStyle = col.fg
    ctx.font = `700 13px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(getInitials(m.name), nx, ny)

    ctx.fillStyle = palette.ink
    ctx.font = `600 12px ${font}`
    ctx.fillText(m.name, nx, ny + 22 * scale + 12)
  }
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  y += graphH

  // Arrows list
  ctx.fillStyle = palette.ink
  ctx.font = `700 16px ${font}`
  ctx.fillText('Các khoản cần chuyển', pad, y + 22)
  y += 34

  if (arrows.length === 0) {
    ctx.fillStyle = palette.muted
    ctx.font = `500 14px ${font}`
    ctx.fillText('Cả nhóm đã tất toán sạch nợ!', pad, y + 22)
    y += 40
  } else {
    for (const a of arrows) {
      ctx.fillStyle = palette.card
      roundRect(ctx, pad, y, W - pad * 2, 34, 8)
      ctx.fill()
      ctx.strokeStyle = palette.line
      ctx.lineWidth = 1
      ctx.stroke()

      ctx.fillStyle = palette.ink
      ctx.font = `500 14px ${font}`
      ctx.fillText(`${nameOf(a.from)}  →  ${nameOf(a.to)}`, pad + 14, y + 22)

      ctx.fillStyle = a.isIndirect ? palette.amber : palette.red
      ctx.font = `700 14px ${font}`
      ctx.textAlign = 'right'
      ctx.fillText(formatVnd(a.amount), W - pad - 14, y + 22)
      ctx.textAlign = 'left'
      y += 40
    }
  }

  y += 18

  // Balances grid
  ctx.fillStyle = palette.ink
  ctx.font = `700 16px ${font}`
  ctx.fillText('Số dư ròng từng người', pad, y + 22)
  y += 34

  const colW = (W - pad * 2 - 12) / 2
  members.forEach((m, idx) => {
    const col = idx % 2
    const row = Math.floor(idx / 2)
    const bx = pad + col * (colW + 12)
    const by = y + row * 46
    const v = balances[m.id] ?? 0

    ctx.fillStyle = palette.card
    roundRect(ctx, bx, by, colW, 38, 8)
    ctx.fill()
    ctx.strokeStyle = palette.line
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = palette.ink
    ctx.font = `600 14px ${font}`
    ctx.fillText(m.name, bx + 12, by + 24)

    ctx.fillStyle = v > 0 ? palette.green : v < 0 ? palette.red : palette.muted
    ctx.font = `700 14px ${font}`
    ctx.textAlign = 'right'
    const label = `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatVnd(Math.abs(v))}`
    ctx.fillText(label, bx + colW - 12, by + 24)
    ctx.textAlign = 'left'
  })

  y += balRows * 46 + 14

  // Footer
  ctx.fillStyle = palette.muted
  ctx.font = `500 12px ${font}`
  ctx.fillText('Xuất từ CircularDebt', pad, y + 18)

  return canvas.toDataURL('image/png')
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export async function downloadOrSharePng(
  dataUrl: string,
  filename: string,
  title: string
): Promise<'shared' | 'downloaded'> {
  const res = await fetch(dataUrl)
  const blob = await res.blob()
  const file = new File([blob], filename, { type: 'image/png' })

  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ title, files: [file] })
      return 'shared'
    } catch {
      // Fallback to download if user cancels or share fails
    }
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}
