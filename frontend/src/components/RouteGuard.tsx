import { Navigate } from 'react-router-dom'
import { useAccess } from '../hooks/useAccess'

type Props = {
  menuUrl: string | null
  children: React.ReactNode
}

// Real per-route enforcement, not just nav-link hiding: every route in App.tsx is wrapped in this.
// menuUrl: null routes (Dashboard only) are always reachable as the safe landing spot after
// login, even for an employee with no role assigned yet. Every other route requires the
// logged-in employee's resolved menu set (their direct Web_Application_Role_Id plus any roles
// from the older C_SA_Web_Application_Employee_Roles_Access table - see rbac.js's /my-access) to
// include this menuUrl. No role from either source = no access to anything but the dashboard,
// by explicit client direction (2026-08-24) - a deliberate change from the previous fail-open
// default, since most live employees currently have no role assigned at all.
export default function RouteGuard({ menuUrl, children }: Props) {
  const { canAccess, loading } = useAccess()

  if (!menuUrl) return <>{children}</>
  if (loading) return null
  if (!canAccess(menuUrl)) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}
