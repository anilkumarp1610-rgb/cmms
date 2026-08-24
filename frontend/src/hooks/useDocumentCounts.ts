import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import type { DocumentFunctionKey } from '../components/DocumentManager'

export function useDocumentCounts(functionKey: DocumentFunctionKey) {
  const [counts, setCounts] = useState<Record<number, number>>({})

  useEffect(() => {
    let cancelled = false
    apiFetch(`/api/masters/documents/${functionKey}/counts`)
      .then((res) => res.json())
      .then((data: { entity_id: number; count: number }[]) => {
        if (cancelled) return
        const map: Record<number, number> = {}
        data.forEach((row) => { map[row.entity_id] = row.count })
        setCounts(map)
      })
      .catch(() => { if (!cancelled) setCounts({}) })
    return () => {
      cancelled = true
    }
  }, [functionKey])

  return counts
}
