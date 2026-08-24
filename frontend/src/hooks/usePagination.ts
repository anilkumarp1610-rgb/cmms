import { useMemo, useState } from 'react'

export function usePagination<T>(items: T[], defaultPageSize = 25) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSizeState] = useState(defaultPageSize)
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const currentPage = Math.min(Math.max(page, 1), totalPages)

  const pageItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return items.slice(start, start + pageSize)
  }, [items, currentPage, pageSize])

  // Changing rows-per-page always jumps back to page 1 - the current page number otherwise stops
  // matching what's on screen (e.g. page 3 of 25-per-page has nothing left at 100-per-page).
  const setPageSize = (next: number) => {
    setPageSizeState(next)
    setPage(1)
  }

  return { page: currentPage, setPage, totalPages, pageItems, total: items.length, pageSize, setPageSize }
}
