import { useCallback, useEffect, useState } from 'react'
import { fetchGroup, fetchGroupReadonly, subscribeGroupChanges } from './api'
import { loadGroupSnapshot, saveGroupSnapshot } from './lib/storage'
import type { GroupData } from './types'

export function useGroup(secret: string, readOnly: boolean) {
  const [data, setData] = useState<GroupData | null>(() => loadGroupSnapshot<GroupData>(secret)?.data ?? null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [offline, setOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false))
  const [cachedAt, setCachedAt] = useState<number | null>(() => loadGroupSnapshot<GroupData>(secret)?.cachedAt ?? null)

  const reload = useCallback(async () => {
    try {
      const g = readOnly ? await fetchGroupReadonly(secret) : await fetchGroup(secret)
      setData(g)
      setNotFound(g === null)
      setFailed(false)
      setOffline(false)
      if (g) {
        saveGroupSnapshot(secret, g)
        setCachedAt(Date.now())
      }
    } catch {
      const snap = loadGroupSnapshot<GroupData>(secret)
      if (snap) {
        setData(snap.data)
        setCachedAt(snap.cachedAt)
        setOffline(true)
        setFailed(false)
      } else {
        setFailed(true)
      }
    } finally {
      setLoading(false)
    }
  }, [secret, readOnly])

  useEffect(() => {
    setLoading(true)
    void reload()
    let timer: ReturnType<typeof setTimeout> | null = null
    const onFocus = () => void reload()
    const onOnline = () => {
      setOffline(false)
      void reload()
    }
    const onOffline = () => setOffline(true)
    const unsub = subscribeGroupChanges(secret, () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => void reload(), 250)
    })
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      if (timer) clearTimeout(timer)
      unsub()
    }
  }, [reload, secret])

  return { data, notFound, loading, failed, offline, cachedAt, reload }
}
