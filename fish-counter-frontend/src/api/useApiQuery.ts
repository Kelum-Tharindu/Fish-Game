import { useCallback, useEffect, useRef, useState } from 'react'
import { toApiError, type ApiError } from './axios'

export interface QueryState<T> {
  data: T | null
  error: ApiError | null
  loading: boolean

  reload: () => void
}

interface Settled<T> {
  requestId: string
  data: T | null
  error: ApiError | null
}

export function useApiQuery<T>(key: string, fetcher: () => Promise<T>): QueryState<T> {
  const [version, setVersion] = useState(0)
  const [settled, setSettled] = useState<Settled<T> | null>(null)
  const fetcherRef = useRef(fetcher)

  useEffect(() => {
    fetcherRef.current = fetcher
  })

  const requestId = `${key}#${version}`

  useEffect(() => {
    let active = true
    fetcherRef.current().then(
      (data) => {
        if (active) setSettled({ requestId, data, error: null })
      },
      (error: unknown) => {
        if (active) setSettled({ requestId, data: null, error: toApiError(error) })
      },
    )
    return () => {
      active = false
    }
  }, [requestId])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const current = settled?.requestId === requestId ? settled : null

  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: current === null,
    reload,
  }
}
