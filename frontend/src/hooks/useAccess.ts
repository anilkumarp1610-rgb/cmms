import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'

type MenuAccess = {
  menu_id: number
  url: string
  module_id: number
  module_name: string
  edit_access: number
  insert_access: number
  delete_access: number
  all_access: number
}

type AccessState = {
  loading: boolean
  isSuperAdmin: boolean
  unrestricted: boolean
  roleNames: string[]
  menus: MenuAccess[]
}

export function useAccess() {
  const [state, setState] = useState<AccessState>({ loading: true, isSuperAdmin: false, unrestricted: true, roleNames: [], menus: [] })

  useEffect(() => {
    let cancelled = false
    apiFetch('/api/rbac/my-access')
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return
        setState({
          loading: false,
          isSuperAdmin: Boolean(data.isSuperAdmin),
          unrestricted: Boolean(data.unrestricted),
          roleNames: data.roleNames || [],
          menus: data.menus || [],
        })
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false, isSuperAdmin: false, unrestricted: true, roleNames: [], menus: [] })
      })
    return () => {
      cancelled = true
    }
  }, [])

  const canAccess = (url: string) => {
    if (state.loading) return true
    if (state.unrestricted || state.isSuperAdmin) return true
    return state.menus.some((m) => m.url === url)
  }

  return { ...state, canAccess }
}
