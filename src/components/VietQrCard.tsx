import { Download, Eye, EyeOff, Maximize2, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useMemo, useState } from 'react'
import { formatVnd } from '../lib/money'
import { decodeQrPayloadFromDataUrl, isValidQrDataUrl } from '../lib/qrImage'
import { defaultTransferMemo, enrichVietQrPayload, extractVietQrInfo, findBankByBin } from '../lib/vietqr'
import type { Member } from '../types'

interface Props {
  receiver: Member
  groupName: string
  fromName: string
  amount: number
  editableMemo?: boolean
  compact?: boolean
}

const decodedCache = new Map<string, string | null>()

export default function VietQrCard({
  receiver,
  groupName,
  fromName,
  amount,
  editableMemo = true,
  compact = false,
}: Props) {
  const staticQr = isValidQrDataUrl(receiver.qrImage) ? receiver.qrImage : null
  const [detectedPayload, setDetectedPayload] = useState<string | null>(null)
  const [showQr, setShowQr] = useState(true)
  const [useDynamic, setUseDynamic] = useState(true)
  const [lightbox, setLightbox] = useState(false)
  const [memo, setMemo] = useState(() => defaultTransferMemo(groupName, fromName, receiver.name))
  const [memoEdited, setMemoEdited] = useState(false)
  const [dynamicUrl, setDynamicUrl] = useState('')

  useEffect(() => {
    if (!memoEdited) {
      setMemo(defaultTransferMemo(groupName, fromName, receiver.name))
    }
  }, [groupName, fromName, receiver.name, memoEdited])

  useEffect(() => {
    setMemoEdited(false)
    setMemo(defaultTransferMemo(groupName, fromName, receiver.name))
  }, [receiver.id, fromName])

  useEffect(() => {
    if (receiver.qrPayload) {
      setDetectedPayload(null)
      return
    }
    if (!staticQr) {
      setDetectedPayload(null)
      return
    }
    if (decodedCache.has(staticQr)) {
      setDetectedPayload(decodedCache.get(staticQr) ?? null)
      return
    }
    let alive = true
    void decodeQrPayloadFromDataUrl(staticQr).then((pl) => {
      decodedCache.set(staticQr, pl)
      if (alive) setDetectedPayload(pl)
    })
    return () => { alive = false }
  }, [receiver.qrPayload, staticQr])

  const basePayload = receiver.qrPayload || detectedPayload || null
  const vietInfo = useMemo(() => extractVietQrInfo(basePayload), [basePayload])
  const bank = vietInfo ? findBankByBin(vietInfo.bankBin) : undefined

  const dynamicPayload = useMemo(() => {
    if (!vietInfo || !basePayload) return null
    return enrichVietQrPayload(basePayload, amount > 0 ? amount : undefined, memo)
  }, [vietInfo, basePayload, amount, memo])

  useEffect(() => {
    if (!dynamicPayload) {
      setDynamicUrl('')
      return
    }
    let alive = true
    void QRCode.toDataURL(dynamicPayload, {
      width: 320,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => { if (alive) setDynamicUrl(url) })
      .catch(() => { if (alive) setDynamicUrl('') })
    return () => { alive = false }
  }, [dynamicPayload])

  const activeUrl = vietInfo && useDynamic && dynamicUrl ? dynamicUrl : staticQr

  if (!staticQr && !vietInfo) {
    return (
      <div className="qr-box">
        <div className="muted">
          Chưa có mã QR của {receiver.name}. Tải ảnh QR hoặc nhập Ngân hàng + STK ở tab “Loại & thành viên”.
        </div>
      </div>
    )
  }

  function downloadQr() {
    if (!activeUrl) return
    const a = document.createElement('a')
    a.href = activeUrl
    a.download = `vietqr-${receiver.name.replace(/\s+/g, '-').toLowerCase()}.png`
    a.click()
  }

  return (
    <>
      <div className="qr-box">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <b>{vietInfo ? `VietQR của ${receiver.name}` : `Ảnh QR của ${receiver.name}`}</b>
            {vietInfo && (
              <div className="muted">
                {bank ? bank.shortName : `BIN ${vietInfo.bankBin}`} · {vietInfo.accountNo}
                {amount > 0 && useDynamic ? ` · ${formatVnd(amount)}` : ''}
              </div>
            )}
          </div>
          <div className="row">
            <button type="button" className="btn sm" onClick={() => setLightbox(true)} title="Phóng to QR">
              <Maximize2 size={14} />Phóng to
            </button>
            <button type="button" className="btn sm" onClick={() => setShowQr(!showQr)}>
              {showQr ? <><EyeOff size={14} />Ẩn</> : <><Eye size={14} />Hiện</>}
            </button>
          </div>
        </div>

        {showQr && (
          <>
            {vietInfo && staticQr && (
              <div className="seg" style={{ marginTop: 8 }}>
                <button type="button" className={useDynamic ? 'on' : ''} onClick={() => setUseDynamic(true)}>
                  VietQR động
                </button>
                <button type="button" className={!useDynamic ? 'on' : ''} onClick={() => setUseDynamic(false)}>
                  Ảnh QR gốc
                </button>
              </div>
            )}

            {vietInfo && useDynamic && editableMemo && (
              <div className="field" style={{ marginTop: 8, marginBottom: 4, textAlign: 'left' }}>
                <label htmlFor={`memo-${receiver.id}`}>Nội dung chuyển khoản (tự bỏ dấu)</label>
                <input
                  id={`memo-${receiver.id}`}
                  value={memo}
                  maxLength={50}
                  onChange={(e) => {
                    setMemoEdited(true)
                    setMemo(e.target.value)
                  }}
                  placeholder="Nội dung CK"
                />
              </div>
            )}

            {activeUrl && (
              <img
                src={activeUrl}
                alt={`QR ${receiver.name}`}
                onClick={() => setLightbox(true)}
                title="Bấm để phóng to"
                style={compact ? { maxWidth: 168 } : undefined}
              />
            )}
          </>
        )}
      </div>

      {lightbox && activeUrl && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => setLightbox(false)}>
          <div className="dialog" style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
              <b>{vietInfo && useDynamic ? `VietQR · ${receiver.name}` : `Ảnh QR của ${receiver.name}`}</b>
              <button type="button" className="btn sm icon-btn" onClick={() => setLightbox(false)} aria-label="Đóng">
                <X size={16} />
              </button>
            </div>
            {vietInfo && useDynamic && amount > 0 && (
              <div className="pos" style={{ marginBottom: 8 }}>{formatVnd(amount)}</div>
            )}
            <img
              src={activeUrl}
              alt={`QR ${receiver.name}`}
              style={{ maxWidth: 320, width: '100%', borderRadius: 8, background: '#fff' }}
            />
            <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
              <button type="button" className="btn sm" onClick={downloadQr}>
                <Download size={14} />Tải ảnh QR
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
