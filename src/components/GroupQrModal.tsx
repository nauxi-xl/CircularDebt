import { Copy, QrCode, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { formatGroupCodeDisplay } from '../lib/groupCode'

interface Props {
  groupName: string
  editSecret?: string
  viewSecret?: string
  readOnly?: boolean
  onClose: () => void
  onCopy: (text: string, label: string) => void
}

export default function GroupQrModal({ groupName, editSecret, viewSecret, readOnly, onClose, onCopy }: Props) {
  const [mode, setMode] = useState<'edit' | 'view'>(readOnly || !editSecret ? 'view' : 'edit')
  const [qrDataUrl, setQrDataUrl] = useState('')

  const base = `${location.origin}${location.pathname}`
  const activeCode = mode === 'edit' && editSecret ? editSecret : (viewSecret ?? '')
  const displayCode = formatGroupCodeDisplay(activeCode)
  const targetUrl = mode === 'edit' && editSecret ? `${base}#/g/${editSecret}` : `${base}#/v/${viewSecret ?? ''}`

  useEffect(() => {
    let alive = true
    QRCode.toDataURL(targetUrl, { width: 280, margin: 2 })
      .then((url) => { if (alive) setQrDataUrl(url) })
      .catch(() => { if (alive) setQrDataUrl('') })
    return () => { alive = false }
  }, [targetUrl])

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="dialog qr-lightbox" onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <h2 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <QrCode size={18} />Chia sẻ nhóm {groupName}
          </h2>
          <button type="button" className="btn sm icon-btn" onClick={onClose} aria-label="Đóng">
            <X size={16} />
          </button>
        </div>

        {!readOnly && editSecret && viewSecret && (
          <div className="seg" style={{ marginBottom: 12 }}>
            <button type="button" className={mode === 'edit' ? 'on' : ''} onClick={() => setMode('edit')}>
              Link chỉnh sửa
            </button>
            <button type="button" className={mode === 'view' ? 'on' : ''} onClick={() => setMode('view')}>
              Link chỉ xem
            </button>
          </div>
        )}

        <div className="muted" style={{ marginBottom: 8 }}>
          {mode === 'edit'
            ? 'Ai có mã này đều có thể xem và chỉnh sửa (trừ khi nhóm bật mã PIN).'
            : 'Chỉ xem đồ thị, số dư, thống kê và quét QR trả nợ. Không sửa được dữ liệu.'}
        </div>

        {displayCode && (
          <div className="row" style={{ justifyContent: 'center', marginBottom: 8 }}>
            <span className="code-pill">{displayCode}</span>
            <button
              type="button"
              className="btn sm"
              onClick={() => onCopy(displayCode, 'Đã chép mã nhóm')}
            >
              <Copy size={14} />Chép mã
            </button>
          </div>
        )}

        {qrDataUrl && <img src={qrDataUrl} alt="Mã QR chia sẻ nhóm" />}

        <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>
          <button
            type="button"
            className="btn primary"
            onClick={() => onCopy(targetUrl, mode === 'edit' ? 'Đã chép link chỉnh sửa' : 'Đã chép link chỉ xem')}
          >
            <Copy size={15} />Chép link {mode === 'edit' ? 'chỉnh sửa' : 'chỉ xem'}
          </button>
        </div>
      </div>
    </div>
  )
}
