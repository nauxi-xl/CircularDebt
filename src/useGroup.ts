import { useCallback, useEffect, useState } from 'react'
import { fetchGroup, fetchGroupReadonly, subscribeGroupChanges } from './api'
import type { GroupData } from './types'

export function useGroup(secret: string, readOnly: boolean) {
  const [data, setData] = useState<GroupData | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const reload = useCallback(async () => {
    try {
      const g = readOnly ? await fetchGroupReadonly(secret) : await fetchGroup(secret)
      setData(g)
      setNotFound(g === null)
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [secret, readOnly])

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
