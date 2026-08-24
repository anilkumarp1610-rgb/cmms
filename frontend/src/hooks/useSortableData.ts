import { useMemo, useState } from 'react'

type SortDirection = 'asc' | 'desc'

export function useSortableData<T>(items: T[], defaultKey?: keyof T) {
  const [sortKey, setSortKey] = useState<keyof T | null>(defaultKey ?? null)
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')

  const sorted = useMemo(() => {
    if (!sortKey) return items
    const copy = [...items]
    copy.sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]
      if (av === bv) return 0
      if (av === undefined || av === null) return 1
      if (bv === undefined || bv === null) return -1
      const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv))
      return sortDirection === 'asc' ? cmp : -cmp
    })
    return copy
  }, [items, sortKey, sortDirection])

  const toggleSort = (key: keyof T) => {
    if (sortKey !== key) {
      setSortKey(key)
      setSortDirection('asc')
    } else {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    }
  }

  return { sorted, sortKey, sortDirection, toggleSort }
}
