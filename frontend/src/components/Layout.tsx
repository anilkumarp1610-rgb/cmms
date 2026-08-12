import { NavLink, Outlet } from 'react-router-dom'
import { Award, Building2, Boxes, CalendarClock, CalendarDays, ClipboardList, Cog, FileText, Handshake, Scale, ShieldAlert, Truck, Users, ShieldCheck, LogOut, Lock, Wrench } from 'lucide-react'
import { clearSession } from '../lib/api'
import { useAccess } from '../hooks/useAccess'

// menuUrl values must match Web_Application_Menu_Url in M_SA_Web_Application_Menus exactly
// (e.g. 'Company', not '/masters/companies') — that's what /api/rbac/my-access resolves against.
//
// Order below matches the client's requested menu sequence (2026-07-21): Company, Employee,
// Equipment, Vendors, Customers, Material, DMS, Maintenance, Audit Register, rest. Departments
// was removed from the sidebar on the same request — the page/route is untouched and still
// reachable scoped from Plants ("Configure departments"), same dual-access pattern already used
// for Sub Department under Department.
const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: ShieldCheck, menuUrl: null },
  { to: '/masters/companies', label: 'Companies', icon: Building2, menuUrl: 'Company' },
  { to: '/masters/employees', label: 'Employees', icon: Users, menuUrl: 'Employee_Master' },
  { to: '/masters/equipment', label: 'Equipment', icon: Cog, menuUrl: 'Equipment' },
  { to: '/masters/vendors', label: 'Vendors', icon: Truck, menuUrl: 'VendorMaster' },
  // Sales Module (real Module 9): Customer is the root of a real Customer -> Program -> Product ->
  // Mould hierarchy. Only Customer gets a top-level entry — Program/Product/Mould each have their
  // own real menu URL too, but are reached scoped from their parent, same as Sub Department under
  // Department (a real menu that's still scoped-only, not a separate sidebar item).
  { to: '/masters/customers', label: 'Customers', icon: Handshake, menuUrl: 'Customer' },
  { to: '/masters/materials', label: 'Materials', icon: Boxes, menuUrl: 'MaterialMaster' },
  // No real Web_Application_Menu_Url exists for this — it's our own generalized addition on top
  // of the DMS, not one of the 76 real PHP menus — so it's always visible rather than RBAC-gated.
  { to: '/masters/document-categories', label: 'DMS Config', icon: FileText, menuUrl: null },
  // Breakdown_Entry.php isn't one of the 76 real RBAC menus despite having 5972 live rows —
  // it seems to have been left out of the client's menu inventory, so this is ungated too.
  { to: '/masters/breakdowns', label: 'Maintenance', icon: Wrench, menuUrl: null },
  // T_CMMS_Audit_Register (and its masters) aren't in the 76-menu inventory at all (checked
  // directly against M_SA_Web_Application_Menus) — same ungated treatment as DMS Config. Points
  // at the primary Register grid now, same "root page in the sidebar, masters behind Setup" shape
  // as Equipment/Employee — the old Audit Setup hub is reached from a Setup button there instead.
  { to: '/masters/audit-register', label: 'Audit Register', icon: Award, menuUrl: null },
  // Checklist Master (real Module 11) IS one of the 76 real menus — gated on its real menu URL.
  { to: '/masters/checklists', label: 'Checklists', icon: ClipboardList, menuUrl: 'Checklist_header' },
  // T_CMMS_LORR_Register isn't in the 76-menu inventory either (same check as Audit Register) —
  // only LORR_Category.php/LORR_Frequency.php exist in the reference app, no register screen.
  // Same "root page in sidebar, masters behind Setup" shape as Equipment/Employee/Audit Register.
  { to: '/masters/lorr-register', label: 'LORR Register', icon: Scale, menuUrl: null },
  // T_CMMS_PokaYoke_Details isn't in the 76-menu inventory either — no PHP controller anywhere in
  // the reference app for it. Scoped to this table only; the bigger Assignment/Checklist
  // Config/Answers/Graph tables found alongside it are deliberately deferred (see plan doc).
  { to: '/masters/pokayoke', label: 'PokaYoke', icon: ShieldAlert, menuUrl: null },
  // Real Module 12 (Maint. Schedule) menus, gated on their real menu URLs this time — unlike the
  // additions above, these three ARE in the 76-menu inventory. Equipment_Scheduling_CI backs
  // T_CMMS_Assignment_Details_v2 (8,122 real rows); the two calendars are its list+drag-drop
  // calendar views (mgnar_calender / emp_calender), both built as a shared list/calendar toggle.
  { to: '/masters/equipment-scheduling', label: 'Equipment Scheduling', icon: CalendarClock, menuUrl: 'Equipment_Scheduling_CI' },
  { to: '/masters/scheduling-calendar', label: 'Scheduling Calendar', icon: CalendarDays, menuUrl: 'mgnar_calender' },
  { to: '/masters/employee-calendar', label: 'Employee Calendar', icon: CalendarDays, menuUrl: 'emp_calender' },
  // Preventive_Maintenance backs T_CMMS_Assignment_Header_New/_Details_New (real menu 53,
  // "Scheduling") - the lighter-used PM engine (11/26 rows) built after Equipment Scheduling.
  { to: '/masters/pm-scheduling', label: 'PM Scheduling', icon: CalendarClock, menuUrl: 'Preventive_Maintenance' },
]

export default function Layout() {
  const { canAccess, isSuperAdmin, unrestricted } = useAccess()

  const handleLogout = () => {
    clearSession()
    window.location.href = '/login'
  }

  const visibleItems = navItems.filter((item) => !item.menuUrl || canAccess(item.menuUrl))
  const showSecurity = isSuperAdmin || unrestricted

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <aside className="fixed inset-y-0 left-0 flex w-72 flex-col border-r border-slate-200 bg-white p-6">
        <div className="mb-8">
          <h2 className="text-xl font-semibold">CMMS</h2>
          <p className="text-sm text-slate-500">Manufacturing Maintenance</p>
        </div>
        <nav className="flex-1 space-y-2">
          {visibleItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
          {showSecurity ? (
            <NavLink
              to="/admin/security"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              <Lock size={16} />
              Security
            </NavLink>
          ) : null}
        </nav>
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          <LogOut size={16} />
          Logout
        </button>
      </aside>
      <main className="ml-72 p-6">
        <Outlet />
      </main>
    </div>
  )
}
