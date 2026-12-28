import { ArrowRight, Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createGroup, fetchGroup, fetchGroupReadonly, resolveGroupCode } from './api'
import { formatGroupCodeDisplay, parseJoinInput, validateCustomCode } from './lib/groupCode'
import { loadRecentGroups, removeRecentGroup, type RecentGroup } from './lib/storage'
import GroupPage from './screens/GroupPage'
import ThemeToggle from './ThemeToggle'
import './styles.css'

type Route = { secret: string; readOnly: boolean } | null

function parseRoute(): Route {
  const gMatch = /^#\/g\/([A-Za-z0-9_-]+)$/.exec(location.hash)
  if (gMatch) return { secret: gMatch[1], readOnly: false }
  const vMatch = /^#\/v\/([A-Za-z0-9_-]+)$/.exec(location.hash)
  if (vMatch) return { secret: vMatch[1], readOnly: true }
  return null
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseRoute)
  useEffect(() => {
    const on = () => setRoute(parseRoute())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  return (
    <div className="wrap">
      {route ? (
        <GroupPage key={`${route.readOnly ? 'v' : 'g'}:${route.secret}`} secret={route.secret} readOnly={route.readOnly} />
      ) : (
        <Home />
      )}
    </div>
  )
}

function Home() {
  const [joinInput, setJoinInput] = useState('')
  const [joinBusy, setJoinBusy] = useState(false)
  const [joinErr, setJoinErr] = useState('')

  const [recent, setRecent] = useState<RecentGroup[]>(loadRecentGroups)

  const [name, setName] = useState('')
  const [customCode, setCustomCode] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [createErr, setCreateErr] = useState('')

  const customValidation = customCode.trim() ? validateCustomCode(customCode) : null

  async function join(e?: React.FormEvent) {
    e?.preventDefault()
    if (joinBusy) return
    setJoinErr('')
    const parsed = parseJoinInput(joinInput)
    if (!parsed) {
      setJoinErr('Nhập mã nhóm (vd: ABCD-EFGH) hoặc dán link nhóm hợp lệ.')
      return
    }
    setJoinBusy(true)
    try {
      if (parsed.hintMode === 'edit') {
        const g = await fetchGroup(parsed.code)
        if (!g) {
          setJoinErr('Không tìm thấy nhóm với link chỉnh sửa này.')
          return
        }
        location.hash = `#/g/${g.code ?? parsed.code}`
        return
      }
      if (parsed.hintMode === 'view') {
        const g = await fetchGroupReadonly(parsed.code)
        if (!g) {
          setJoinErr('Không tìm thấy nhóm với link chỉ xem này.')
          return
        }
        location.hash = `#/v/${g.code ?? parsed.code}`
        return
      }
      const res = await resolveGroupCode(parsed.code)
      if (!res.found || !res.secret) {
        setJoinErr('Không tìm thấy nhóm. Kiểm tra lại mã hoặc đường dẫn.')
        return
      }
      location.hash = `#/${res.readOnly ? 'v' : 'g'}/${res.secret}`
    } catch (error) {
      setJoinErr((error as Error).message)
    } finally {
      setJoinBusy(false)
    }
  }

  async function create(e?: React.FormEvent) {
    e?.preventDefault()
    if (createBusy || !name.trim()) return
    setCreateErr('')
    if (customValidation && !customValidation.valid) {
      setCreateErr(customValidation.error ?? 'Mã nhóm không hợp lệ.')
      return
    }
    setCreateBusy(true)
    try {
      const s = await createGroup(name.trim(), customValidation ? customValidation.normalized : undefined)
      try { sessionStorage.setItem('cd:new:' + s, '1') } catch { /* storage blocked */ }
      location.hash = '#/g/' + s
    } catch (error) {
      setCreateErr((error as Error).message)
      setCreateBusy(false)
    }
  }

  return (
    <div className="home-stack">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <div>
          <h1>CircularDebt</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            Ghi chi tiêu, cho mượn và trả nợ nhóm qua một link chung, không cần tài khoản.
          </p>
        </div>
        <ThemeToggle />
      </div>

      {/* Block 1: Join existing group */}
      <section className="card" style={{ padding: 16 }}>
        <h2>Vào nhóm có sẵn</h2>
        <form onSubmit={join} className="row" style={{ alignItems: 'stretch' }}>
          <input
            aria-label="Mã nhóm hoặc link"
            value={joinInput}
            onChange={(e) => { setJoinInput(e.target.value); setJoinErr('') }}
            placeholder="Nhập mã nhóm (ABCD-EFGH) hoặc dán link…"
            style={{ flex: 1, minWidth: 180 }}
          />
          <button className="btn primary" disabled={joinBusy || !joinInput.trim()}>
            {joinBusy ? 'Đang tìm…' : <>Vào nhóm<ArrowRight size={15} /></>}
          </button>
        </form>
        {joinErr && <div className="err" role="alert" style={{ marginTop: 6 }}>{joinErr}</div>}
      </section>

      {/* Block 2: Recent groups (only when >= 1) */}
      {recent.length > 0 && (
        <section className="card" style={{ padding: 16 }}>
          <h2>Nhóm gần đây</h2>
          <div className="recent-list">
            {recent.map((g) => (
              <div key={`${g.readOnly ? 'v' : 'g'}:${g.code}`} className="recent-item">
                <a
                  href={`#/${g.readOnly ? 'v' : 'g'}/${g.code}`}
                  className="recent-link"
                >
                  <span className="recent-name">{g.name}</span>
                  <span className="row" style={{ gap: 6 }}>
                    <span className="code-pill">{formatGroupCodeDisplay(g.code)}</span>
                    <span className={g.readOnly ? 'badge amber' : 'badge green'}>
                      {g.readOnly ? 'Chỉ xem' : 'Sửa'}
                    </span>
                  </span>
                </a>
                <button
                  type="button"
                  className="btn sm icon-btn"
                  aria-label={`Xóa ${g.name} khỏi lịch sử`}
                  onClick={() => setRecent(removeRecentGroup(g.code, g.readOnly))}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Block 3: Create new group */}
      <section className="card" style={{ padding: 16 }}>
        <h2>Tạo nhóm mới</h2>
        <form onSubmit={create}>
          <div className="field">
            <label htmlFor="gn">Tên nhóm</label>
            <input
              id="gn"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Nhóm Đà Lạt"
              maxLength={100}
            />
          </div>
          <div className="field">
            <label htmlFor="gc">Mã nhóm tùy chọn (để trống để tự sinh)</label>
            <input
              id="gc"
              value={customCode}
              onChange={(e) => { setCustomCode(e.target.value); setCreateErr('') }}
              placeholder="VD: nhom-da-lat (4–32 ký tự a-z, 0-9, -)"
              maxLength={32}
            />
            {customValidation && !customValidation.valid && (
              <div className="err">{customValidation.error}</div>
            )}
            {customCode.trim() !== '' && (!customValidation || customValidation.valid) && (
              <div className="callout warn" style={{ marginTop: 6, marginBottom: 0 }}>
                <div className="callout-body">
                  Mã tự đặt có thể bị người khác đoán trúng — nên bật mã PIN chỉnh sửa nếu nhóm có thông tin QR/STK nhạy cảm.
                </div>
              </div>
            )}
          </div>
          {createErr && <div className="err" role="alert">{createErr}</div>}
          <button
            className="btn primary"
            style={{ width: '100%' }}
            disabled={createBusy || !name.trim() || !!(customValidation && !customValidation.valid)}
          >
            <Plus size={15} />{createBusy ? 'Đang tạo…' : 'Tạo nhóm mới'}
          </button>
        </form>
      </section>
    </div>
  )
}
