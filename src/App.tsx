import { useEffect, useState } from 'react'
import { createGroup } from './api'
import GroupPage from './screens/GroupPage'
import ThemeToggle from './ThemeToggle'
import './styles.css'

type Route = { secret: string; readOnly: boolean } | null

function parseRoute(): Route {
  const gMatch = /^#\/g\/([\w-]+)$/.exec(location.hash)
  if (gMatch) return { secret: gMatch[1], readOnly: false }
  const vMatch = /^#\/v\/([\w-]+)$/.exec(location.hash)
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
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function create(e?: React.FormEvent) {
    e?.preventDefault()
    if (busy || !name.trim()) return
    setBusy(true)
    setErr('')
    try {
      const s = await createGroup(name)
      try { sessionStorage.setItem('cd:new:' + s, '1') } catch { /* storage blocked */ }
      location.hash = '#/g/' + s
    } catch (error) {
      setErr((error as Error).message)
      setBusy(false)
    }
  }

  return (
    <div style={{ maxWidth: 420, margin: '14vh auto 0' }}>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <h1>CircularDebt</h1>
        <ThemeToggle />
      </div>
      <div className="card" style={{ padding: 20 }}>
        <p className="muted" style={{ marginTop: 0 }}>
          Ghi chi tiêu, cho mượn và trả nợ của nhóm bạn qua một link chung, không cần tài khoản.
        </p>
        <form onSubmit={create}>
          <div className="field">
            <label htmlFor="gn">Tên nhóm</label>
            <input
              id="gn"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Nhóm Đà Lạt"
              maxLength={100}
              autoFocus
            />
          </div>
          {err && <div className="err" role="alert">{err}</div>}
          <button className="btn primary" style={{ width: '100%' }} disabled={busy || !name.trim()}>
            {busy ? 'Đang tạo…' : 'Tạo nhóm mới'}
          </button>
        </form>
      </div>
    </div>
  )
}
