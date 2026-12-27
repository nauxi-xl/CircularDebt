import { formatVnd } from './money'
import type { Arrow, Member } from '../types'

interface PaymentCardOptions {
  groupName: string
  arrow: Arrow
  fromName: string
  toName: string
  members: Member[]
  theme: 'light' | 'dark'
  qrDataUrl: string | null
  memo: string
  bankShortName?: string
  accountNo?: string
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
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

export async function renderPaymentCardPng(opts: PaymentCardOptions): Promise<string> {
  const { groupName, arrow, fromName, toName, members, theme, qrDataUrl, memo, bankShortName, accountNo } = opts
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

  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '?'
  const detailLines: { label: string; amt: string; positive: boolean }[] = []
  for (const e of arrow.directEntries) {
    detailLines.push({
      label: `${e.date} · ${e.note || (e.kind === 'loan' ? 'Cho mượn' : 'Chi chung')}`,
      amt: `+${formatVnd(e.amount)}`,
      positive: true,
    })
  }
  for (const e of arrow.counterEntries) {
    detailLines.push({
      label: `${e.date} · ${e.note || 'Ngược chiều / đã trả'}`,
      amt: `−${formatVnd(e.amount)}`,
      positive: false,
    })
  }
  for (const adj of arrow.adjustments) {
    const isPlus = adj.kind === 'bridge_in'
    const label =
      adj.kind === 'cycle'
        ? `Triệt tiêu vòng ${adj.path.map(nameOf).join(' → ')}`
        : adj.kind === 'bridge_in'
          ? `Nhận bắc cầu qua ${nameOf(adj.via)}`
          : `Bắc cầu qua ${nameOf(adj.via)} → ${nameOf(adj.to)}`
    detailLines.push({
      label,
      amt: `${isPlus ? '+' : '−'}${formatVnd(adj.amount)}`,
      positive: isPlus,
    })
  }

  const shownLines = detailLines.slice(0, 6)
  const extraCount = Math.max(0, detailLines.length - shownLines.length)

  const qrImg = qrDataUrl ? await loadImage(qrDataUrl) : null
  const W = 720
  const pad = 28
  const headerH = 74
  const heroH = 112
  const qrBoxH = qrImg ? 320 : 88
  const detailsH = shownLines.length > 0 ? 40 + shownLines.length * 32 + (extraCount > 0 ? 24 : 0) + 16 : 0
  const footerH = 42
  const H = pad + headerH + heroH + qrBoxH + detailsH + footerH + pad

  const canvas = document.createElement('canvas')
  const dpr = 2
  canvas.width = W * dpr
  canvas.height = H * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Không khởi tạo được Canvas để xuất thẻ.')
  ctx.scale(dpr, dpr)

  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

  // Background + top accent bar
  ctx.fillStyle = palette.bg
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = arrow.isIndirect ? palette.amber : palette.green
  ctx.fillRect(0, 0, W, 6)

  // Header
  let y = pad + 6
  ctx.fillStyle = palette.ink
  ctx.font = `700 22px ${font}`
  ctx.fillText(groupName || 'CircularDebt', pad, y + 22)

  ctx.fillStyle = palette.muted
  ctx.font = `500 13px ${font}`
  const tag = arrow.isIndirect ? 'Thẻ thanh toán (Tối giản bắc cầu)' : 'Thẻ thanh toán cá nhân'
  ctx.fillText(`${tag}  ·  ${new Date().toLocaleDateString('vi-VN')}`, pad, y + 46)
  y += headerH

  // Hero card
  ctx.fillStyle = palette.card
  roundRect(ctx, pad, y, W - pad * 2, 96, 12)
  ctx.fill()
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.fillStyle = palette.muted
  ctx.font = `500 14px ${font}`
  ctx.textAlign = 'center'
  ctx.fillText(`${fromName} cần chuyển cho ${toName}`, W / 2, y + 32)

  ctx.fillStyle = arrow.isIndirect ? palette.amber : palette.green
  ctx.font = `700 32px ${font}`
  ctx.fillText(formatVnd(arrow.amount), W / 2, y + 72)
  ctx.textAlign = 'left'
  y += heroH

  // QR Box (always pure white backing around QR so bank apps scan reliably in dark mode)
  ctx.fillStyle = palette.card
  roundRect(ctx, pad, y, W - pad * 2, qrBoxH - 16, 12)
  ctx.fill()
  ctx.strokeStyle = palette.line
  ctx.stroke()

  if (qrImg) {
    const qrSize = 196
    const qx = (W - qrSize) / 2
    const qy = y + 18
    ctx.fillStyle = '#ffffff'
    roundRect(ctx, qx - 10, qy - 10, qrSize + 20, qrSize + 20, 10)
    ctx.fill()
    ctx.drawImage(qrImg, qx, qy, qrSize, qrSize)

    ctx.textAlign = 'center'
    ctx.fillStyle = palette.ink
    ctx.font = `600 14px ${font}`
    const bankLine = bankShortName && accountNo
      ? `${bankShortName} · ${accountNo}`
      : `Mã QR nhận tiền của ${toName}`
    ctx.fillText(bankLine, W / 2, qy + qrSize + 30)

    if (memo) {
      ctx.fillStyle = palette.muted
      ctx.font = `500 13px ${font}`
      ctx.fillText(`Nội dung CK: ${memo}`, W / 2, qy + qrSize + 52)
    }
    ctx.textAlign = 'left'
  } else {
    ctx.fillStyle = palette.muted
    ctx.font = `500 14px ${font}`
    ctx.textAlign = 'center'
    ctx.fillText(`${toName} chưa cài mã QR nhận tiền.`, W / 2, y + 42)
    ctx.textAlign = 'left'
  }
  y += qrBoxH

  // Detail lines
  if (shownLines.length > 0) {
    ctx.fillStyle = palette.ink
    ctx.font = `700 15px ${font}`
    ctx.fillText('Chi tiết cấu thành', pad, y + 20)
    y += 32

    for (const line of shownLines) {
      ctx.fillStyle = palette.card
      roundRect(ctx, pad, y, W - pad * 2, 28, 6)
      ctx.fill()

      ctx.fillStyle = palette.ink
      ctx.font = `400 13px ${font}`
      const text = line.label.length > 52 ? line.label.slice(0, 51) + '…' : line.label
      ctx.fillText(text, pad + 12, y + 19)

      ctx.fillStyle = line.positive ? palette.green : palette.red
      ctx.font = `600 13px ${font}`
      ctx.textAlign = 'right'
      ctx.fillText(line.amt, W - pad - 12, y + 19)
      ctx.textAlign = 'left'
      y += 32
    }

    if (extraCount > 0) {
      ctx.fillStyle = palette.muted
      ctx.font = `500 12px ${font}`
      ctx.fillText(`... và ${extraCount} khoản chi tiết khác`, pad, y + 16)
      y += 24
    }
    y += 16
  }

  // Footer
  ctx.fillStyle = palette.muted
  ctx.font = `500 12px ${font}`
  ctx.fillText('Tạo bởi CircularDebt · Quét mã trên app ngân hàng để trả đúng số tiền', pad, y + 20)

  return canvas.toDataURL('image/png')
}
