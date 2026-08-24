import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Award, Building2, Boxes, CalendarClock, ChevronDown, ClipboardCheck, Cog, FileText, Handshake, Hammer, LayoutGrid, Network, Scale, ShieldAlert, Truck, Users, ShieldCheck, Lock, Wrench } from 'lucide-react'
import { clearSession } from '../lib/api'
import { useAccess } from '../hooks/useAccess'
import TopBar from './TopBar'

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
  // No real Web_Application_Menu_Url existed for this pre-2026-08-24 (own addition on top of the
  // DMS, not one of the original 76 PHP menus) - now gated on a new 'DMS_Config' menu row created
  // for the full-RBAC-coverage pass (2026-08-24, client request: every route individually gated).
  { to: '/masters/document-categories', label: 'DMS Config', icon: FileText, menuUrl: 'DMS_Config' },
  // Maintenance (2026-08-23 client request): a group with 3 submenus rather than one flat link
  // to Breakdown Entry. Breakdown_Entry.php isn't one of the original 76 real RBAC menus despite
  // having 5972 live rows - now gated on a new 'Breakdown_Entry' menu row (2026-08-24).
  {
    label: 'Maintenance', icon: Wrench, menuUrl: null,
    children: [
      { to: '/breakdowns', label: 'Breakdown Maintenance', icon: Wrench, menuUrl: 'Breakdown_Entry' },
      // Planned Maintenance -> Equipment Scheduling (T_CMMS_Assignment_Details_v2, 8,122 real
      // rows, real menu Equipment_Scheduling_CI) per explicit client direction (2026-08-23) over
      // the newer-generation PM Scheduling table (T_CMMS_Assignment_Header_New/_Details_New,
      // 11/26 rows) — see the dev plan for the full comparison of the two scheduling engines.
      // Moved to its own root route (2026-08-24, client request) — Scheduling Calendar/Employee
      // Calendar moved under it too (/planned-maintainance/scheduling-calendar,
      // /planned-maintainance/employee-calendar), reached via buttons on this page rather than
      // their own top-level nav entries, same "root page, sub-views behind it" shape used
      // repeatedly this session (KPI Dashboard, PR-PO, Audit/AMC/LORR/PokaYoke Register).
      { to: '/planned-maintainance', label: 'Planned Maintenance', icon: CalendarClock, menuUrl: 'Equipment_Scheduling_CI' },
      // Horizontal_Deployment.php (Transactions/) — fans one corrective action out across
      // multiple Equipment within a Cell in one submission. Distinct from BD_Monitor's "Schedule
      // Follow-up" on Breakdown Entry (always tied to one specific breakdown) — this form has no
      // breakdown context. 6 real batches live.
      { to: '/masters/horizontal-deployment', label: 'Horizontal Deployment', icon: Network, menuUrl: 'Horizontal_Deployment' },
    ],
  },
  // T_CMMS_Audit_Register (and its masters) aren't in the original 76-menu inventory at all -
  // now gated on a new 'Audit_Register' menu row (2026-08-24). Points at the primary Register
  // grid, same "root page in the sidebar, masters behind Setup" shape as Equipment/Employee — the
  // old Audit Setup hub is reached from a Setup button there instead.
  { to: '/audit-register', label: 'Audit Register', icon: Award, menuUrl: 'Audit_Register' },
  // T_CMMS_AMC_Details wasn't in the original 76-menu inventory either - now gated on a new
  // 'AMC_Register' menu row (2026-08-24).
  { to: '/amc-register', label: 'AMC Register', icon: CalendarClock, menuUrl: 'AMC_Register' },
  // Checklist Master (real Module 11) moved out of the top-level sidebar (2026-08-23, client
  // request) — it's now reached only scoped from an equipment row ("Checklists" icon on Equipment
  // Master), same dual-access-removed pattern as Departments losing its own top-level slot. The
  // route/page itself is untouched, still gated on the real menu URL internally where relevant.
  // T_CMMS_LORR_Register does have reference controllers (controllers/LORR/LORR_Register.php,
  // My_LORR_Register.php, LORR_Graph.php) - the register page now has Dashboard/Register/My LORR
  // Tasks tabs (same shape as Audit Register) all behind this one nav entry. Moved to its own
  // top-level route (2026-08-24, client request) - /masters/lorr-register -> /lorr.
  { to: '/lorr', label: 'LORR Register', icon: Scale, menuUrl: 'LORR_Register' },
  // T_CMMS_PokaYoke_Details (controllers/PokaYoke/PokaYoke_Register.php) - the register page now
  // has Dashboard/Register/My PokaYoke Tasks tabs (same shape as Audit/LORR Register), plus a
  // per-row Checklist & Schedule manager (checklist-point config + occurrence generation). Moved
  // to its own top-level route (2026-08-24, client request) - /masters/pokayoke -> /pokayoke.
  { to: '/pokayoke', label: 'PokaYoke', icon: ShieldAlert, menuUrl: 'PokaYoke_Register' },
  // Scheduling Calendar (mgnar_calender, generic — all entries) and Employee Calendar
  // (emp_calender, scoped to the logged-in employee via SchedulingCalendarView's
  // scopeToEmployeeId) lost their own top-level nav slots on 2026-08-24 (client request) — both
  // moved under Planned Maintenance's routes (/planned-maintainance/scheduling-calendar,
  // /planned-maintainance/employee-calendar) and are reached via buttons on that page instead,
  // same dual-access-removed pattern as Departments/Checklist Master. Still real RBAC menu URLs,
  // just no longer surfaced as their own sidebar rows.
  // Preventive_Maintenance backs T_CMMS_Assignment_Header_New/_Details_New (real menu 53,
  // "Scheduling") - the lighter-used PM engine (11/26 rows) built after Equipment Scheduling.
  { to: '/masters/pm-scheduling', label: 'PM Scheduling', icon: CalendarClock, menuUrl: 'Preventive_Maintenance' },
  // My Assignments (application_old_new/Transactions/My_Assignments.php): a personal filtered
  // view over the same T_CMMS_Assignment_Details_v2 table Equipment Scheduling already owns -
  // no new table, just a scoped "assigned to me" list + a lightweight status-update dialog.
  // Not in the original 76-menu inventory - now gated on a new 'My_Assignments' menu row (2026-08-24).
  { to: '/my-assignments', label: 'My Assignments', icon: ClipboardCheck, menuUrl: 'My_Assignments' },
  // My PokaYoke (application_old_new/PokaYoke/My_PokaYoke.php + Assignment_Schedule_Update.php):
  // the execution layer on the PokaYoke Details register - list, Attend, Checklist, Close. Its own
  // top-level nav entry/route was removed (2026-08-24, client request) - the same panel
  // (PokaYokeMyTasksPanel) is still reachable as the "My PokaYoke Tasks" tab on the PokaYoke page.
  // PR-PO Transactions (PRPO_Entry.php, 951 lines) is the sole top-level entry point for this area
  // - same "root page in sidebar, masters behind Setup" pattern as Equipment/Audit Register/
  // Material. Moved to its own top-level route (2026-08-24, client request) -
  // /masters/prpo-transactions -> /prpo. The 6 lookup masters (Cost Center, Expense Category,
  // Purchase Account, Reason, Route, Currency Exg. Rate, page `/masters/prpo`) that feed it stay
  // out of the top-level sidebar, reached only via a Setup button on this screen.
  // Spare-item PR/PO path only (Service/Invoice/Provision deliberately deferred - see prpoTransactions.js).
  // Gated on a new 'PRPO_Transactions' menu row (2026-08-24) - not in the original 76-menu inventory.
  { to: '/prpo', label: 'PR-PO Transactions', icon: FileText, menuUrl: 'PRPO_Transactions' },
  // Section 8 item 6 (2026-08-23): Repairs_Register.php/Create_Challan.php/Inward_Challan_Item.php
  // turned out to be one 3-stage lifecycle on one table, not three separate features. Moved to its
  // own top-level route (2026-08-24, client request) - /masters/repairs-register -> /repairs.
  // Gated on a new 'Repairs_Register' menu row (2026-08-24).
  { to: '/repairs', label: 'Repairs Register', icon: Hammer, menuUrl: 'Repairs_Register' },
  // KPI Dashboard is now the sole top-level nav entry for this whole area (2026-08-23, client
  // request) - MTTR/MTBF/BD% computed from Run Hours + Breakdown occurrences
  // (V_CMMS_BD_KPI_BDP_Periodic_Graph_Data), drill-down by hierarchy. Run Hours and KPI Target
  // Entry (the inputs it's computed from) moved out of the sidebar entirely - reached only via
  // the Setup button on this screen (/kpi-dashboard/setup), same "root page in sidebar, masters
  // behind Setup" pattern as Material/PR-PO Transactions. Gated on a new 'KPI_Dashboard' menu row.
  { to: '/kpi-dashboard', label: 'KPI Dashboard', icon: LayoutGrid, menuUrl: 'KPI_Dashboard' },
]

export default function Layout() {
  const { canAccess, isSuperAdmin, unrestricted, roleNames } = useAccess()
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      return localStorage.getItem('cmms-sidebar-open') !== 'false'
    } catch {
      return true
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('cmms-sidebar-open', String(sidebarOpen))
    } catch {
      // ignore storage failures (private browsing, etc.)
    }
  }, [sidebarOpen])

  const handleLogout = () => {
    clearSession()
    window.location.href = '/login'
  }

  const location = useLocation()
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})
  const toggleGroup = (label: string) => setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }))

  const visibleItems = navItems
    .filter((item) => !item.menuUrl || canAccess(item.menuUrl))
    .map((item) => ('children' in item ? { ...item, children: item.children.filter((c) => !c.menuUrl || canAccess(c.menuUrl)) } : item))
  const showSecurity = isSuperAdmin || canAccess('Security_Admin')

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-80 flex-col border-r border-slate-200 bg-white p-6 transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-8">
          <h2 className="text-xl font-semibold">CMMS</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Manufacturing Maintenance</p>
        </div>
        <nav className="flex-1 space-y-2 overflow-y-auto">
          {visibleItems.map((item) => {
            if ('children' in item) {
              const hasActiveChild = item.children.some((c) => location.pathname === c.to || location.pathname.startsWith(`${c.to}/`))
              const isOpen = openGroups[item.label] ?? hasActiveChild
              const Icon = item.icon
              return (
                <div key={item.label}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(item.label)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Icon size={16} />
                    <span className="flex-1 text-left">{item.label}</span>
                    <ChevronDown size={14} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen ? (
                    <div className="ml-4 mt-1 space-y-1 border-l border-slate-200 pl-3 dark:border-slate-700">
                      {item.children.map((child) => (
                        <NavLink
                          key={child.to}
                          to={child.to}
                          className={({ isActive }) =>
                            `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                              isActive
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                            }`
                          }
                        >
                          <child.icon size={16} />
                          {child.label}
                        </NavLink>
                      ))}
                    </div>
                  ) : null}
                </div>
              )
            }

            const { to, label, icon: Icon } = item
            return (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`
                }
              >
                <Icon size={16} />
                {label}
              </NavLink>
            )
          })}
          {showSecurity ? (
            <NavLink
              to="/admin/security"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`
              }
            >
              <Lock size={16} />
              Security
            </NavLink>
          ) : null}
        </nav>
      </aside>
      <TopBar
        isSuperAdmin={isSuperAdmin}
        unrestricted={unrestricted}
        roleNames={roleNames}
        onLogout={handleLogout}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
      />
      <main className={`px-6 pb-6 pt-[88px] transition-[margin] duration-200 ${sidebarOpen ? 'ml-80' : 'ml-0'}`}>
        <Outlet />
      </main>
    </div>
  )
}
