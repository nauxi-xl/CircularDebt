import { useCallback, useEffect, useState } from 'react'
import { fetchGroup, subscribeGroupChanges } from './api'
import type { GroupData } from './types'

export function useGroup(secret: string) {
  const [data, setData] = useState<GroupData | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const reload = useCallback(async () => {
    try {
      const g = await fetchGroup(secret)
      setData(g)
      setNotFound(g === null)
      setFailed(false)
    } catch {
      setFailed(true) // network/server error: keep the data we already have
    } finally {
      setLoading(false)
    }
  }, [secret])

  useEffect(() => {
    setLoading(true)
    void reload()
    let timer: ReturnType<typeof setTimeout> | null = null
    const onFocus = () => void reload()
    const unsub = subscribeGroupChanges(secret, () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => void reload(), 250)
    })
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      if (timer) clearTimeout(timer)
      unsub()
    }
  }, [reload, secret])

  return { data, notFound, loading, failed, reload }
}
