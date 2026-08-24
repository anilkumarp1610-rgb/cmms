import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'

// Generic "counts per entity" fetcher for grid-row badges (spares, checklists, etc.)
// — expects the endpoint to return [{ entity_id, count }, ...].
export function useCounts(url: string) {
  const [counts, setCounts] = useState<Record<number, number>>({})

  useEffect(() => {
    let cancelled = false
    apiFetch(url)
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
  }, [url])

  return counts
}
