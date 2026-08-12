import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Plus, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'

type Role = { id: number; name: string; status?: string }
type RoleAccessRow = {
  menu_id: number
  menu_name: string
  module_id: number
  module_name: string
  edit_access: number
  insert_access: number
  delete_access: number
  all_access: number
  active: number
}
type Employee = { id: number; employee_name?: string; department_id?: number }
type Department = { id: number; department_name?: string }
type SubDepartment = { id: number; sub_department_name?: string; department_id?: number }
type EmployeeRole = {
  id: number
  employee_id: number
  employee_name: string
  role_id: number
  role_name: string
  department_id?: number
  department_name?: string
  sub_department_id?: number
  sub_department_name?: string
}

export default function SecurityPage() {
  const [roles, setRoles] = useState<Role[]>([])
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null)
  const [roleAccess, setRoleAccess] = useState<RoleAccessRow[]>([])
  const [loadingMatrix, setLoadingMatrix] = useState(false)
  const [newRoleName, setNewRoleName] = useState('')

  const [employees, setEmployees] = useState<Employee[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [employeeRoles, setEmployeeRoles] = useState<EmployeeRole[]>([])
  const [assignDialogOpen, setAssignDialogOpen] = useState(false)
  const [assignForm, setAssignForm] = useState({ employee_id: '', role_id: '', department_id: '', sub_department_id: '' })
  const [message, setMessage] = useState('')

  const loadRoles = async () => {
    const res = await apiFetch('/api/rbac/roles')
    setRoles(await res.json())
  }

  const loadEmployeeRoles = async () => {
    const res = await apiFetch('/api/rbac/employee-roles')
    setEmployeeRoles(await res.json())
  }

  const loadSupportData = async () => {
    const [empRes, deptRes, subDeptRes] = await Promise.all([
      apiFetch('/api/masters/employees'),
      apiFetch('/api/masters/departments'),
      apiFetch('/api/masters/subdepartments'),
    ])
    setEmployees(await empRes.json())
    setDepartments(await deptRes.json())
    setSubDepartments(await subDeptRes.json())
  }

  useEffect(() => {
    loadRoles()
    loadEmployeeRoles()
    loadSupportData()
  }, [])

  const loadRoleAccess = async (roleId: number) => {
    setLoadingMatrix(true)
    setSelectedRoleId(roleId)
    try {
      const res = await apiFetch(`/api/rbac/role-access/${roleId}`)
      setRoleAccess(await res.json())
    } finally {
      setLoadingMatrix(false)
    }
  }

  const updateAccess = async (row: RoleAccessRow, changes: Partial<RoleAccessRow>) => {
    if (!selectedRoleId) return
    const updated = { ...row, ...changes }
    setRoleAccess((prev) => prev.map((r) => (r.menu_id === row.menu_id ? updated : r)))
    await apiFetch(`/api/rbac/role-access/${selectedRoleId}/${row.menu_id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        edit_access: Boolean(updated.edit_access),
        insert_access: Boolean(updated.insert_access),
        delete_access: Boolean(updated.delete_access),
        all_access: Boolean(updated.all_access),
        active: Boolean(updated.active),
      }),
    })
  }

  const createRole = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newRoleName.trim()) return
    await apiFetch('/api/rbac/roles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newRoleName, status: 'Active' }),
    })
    setNewRoleName('')
    loadRoles()
  }

  const openAssign = () => {
    setAssignForm({ employee_id: '', role_id: '', department_id: '', sub_department_id: '' })
    setMessage('')
    setAssignDialogOpen(true)
  }

  const submitAssign = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')
    const response = await apiFetch('/api/rbac/employee-roles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employee_id: Number(assignForm.employee_id),
        role_id: Number(assignForm.role_id),
        department_id: assignForm.department_id ? Number(assignForm.department_id) : null,
        sub_department_id: assignForm.sub_department_id ? Number(assignForm.sub_department_id) : null,
      }),
    })
    if (!response.ok) {
      setMessage('Unable to assign role')
      return
    }
    setAssignDialogOpen(false)
    loadEmployeeRoles()
  }

  const removeAssignment = async (id: number) => {
    await apiFetch(`/api/rbac/employee-roles/${id}`, { method: 'DELETE' })
    loadEmployeeRoles()
  }

  const filteredSubDepartments = assignForm.department_id
    ? subDepartments.filter((sd) => String(sd.department_id) === assignForm.department_id)
    : subDepartments

  const groupedAccess = roleAccess.reduce<Record<string, RoleAccessRow[]>>((acc, row) => {
    acc[row.module_name] = acc[row.module_name] || []
    acc[row.module_name].push(row)
    return acc
  }, {})

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Security</h1>
        <p className="text-sm text-slate-500">Manage roles, menu permissions, and which employees hold which roles.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold">Roles</h2>
          <ul className="mb-4 space-y-1">
            {roles.map((role) => (
              <li key={role.id}>
                <button
                  onClick={() => loadRoleAccess(role.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm ${selectedRoleId === role.id ? 'bg-blue-600 text-white' : 'hover:bg-slate-100'}`}
                >
                  {role.name}
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={createRole} className="flex gap-2">
            <input
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              placeholder="New role name"
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
            />
            <button type="submit" className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white">Add</button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold">Menu Permissions</h2>
          {!selectedRoleId ? (
            <p className="text-sm text-slate-500">Select a role to edit its menu permissions.</p>
          ) : loadingMatrix ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : (
            <div className="max-h-[60vh] space-y-4 overflow-y-auto">
              {Object.entries(groupedAccess).map(([moduleName, rows]) => (
                <div key={moduleName}>
                  <h3 className="mb-1 text-sm font-semibold text-slate-600">{moduleName}</h3>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-400">
                        <th className="py-1">Menu</th>
                        <th className="w-12 text-center">Edit</th>
                        <th className="w-12 text-center">Insert</th>
                        <th className="w-12 text-center">Delete</th>
                        <th className="w-12 text-center">All</th>
                        <th className="w-14 text-center">Active</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.menu_id} className="border-t border-slate-100">
                          <td className="py-1.5">{row.menu_name}</td>
                          <td className="text-center"><input type="checkbox" checked={Boolean(row.edit_access)} onChange={(e) => updateAccess(row, { edit_access: e.target.checked ? 1 : 0 })} /></td>
                          <td className="text-center"><input type="checkbox" checked={Boolean(row.insert_access)} onChange={(e) => updateAccess(row, { insert_access: e.target.checked ? 1 : 0 })} /></td>
                          <td className="text-center"><input type="checkbox" checked={Boolean(row.delete_access)} onChange={(e) => updateAccess(row, { delete_access: e.target.checked ? 1 : 0 })} /></td>
                          <td className="text-center"><input type="checkbox" checked={Boolean(row.all_access)} onChange={(e) => updateAccess(row, { all_access: e.target.checked ? 1 : 0 })} /></td>
                          <td className="text-center"><input type="checkbox" checked={Boolean(row.active)} onChange={(e) => updateAccess(row, { active: e.target.checked ? 1 : 0 })} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Employee Role Assignments</h2>
          <button onClick={openAssign} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            <Plus size={16} />
            Assign Role
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-500">
                <th className="px-3 py-2">Employee</th>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">Department</th>
                <th className="px-3 py-2">Sub-Department</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {employeeRoles.length ? employeeRoles.map((er) => (
                <tr key={er.id} className="border-b border-slate-100">
                  <td className="px-3 py-2">{er.employee_name}</td>
                  <td className="px-3 py-2">{er.role_name}</td>
                  <td className="px-3 py-2">{er.department_name || '-'}</td>
                  <td className="px-3 py-2">{er.sub_department_name || '-'}</td>
                  <td className="px-3 py-2">
                    <button onClick={() => removeAssignment(er.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                  </td>
                </tr>
              )) : <tr><td colSpan={5} className="px-3 py-4 text-slate-500">No role assignments yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
        <DialogContent>
          <form onSubmit={submitAssign}>
            <DialogHeader>
              <DialogTitle>Assign Role</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={assignForm.employee_id} onChange={(e) => setAssignForm({ ...assignForm, employee_id: e.target.value })}>
                <option value="">Select Employee</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.employee_name}</option>)}
              </select>
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={assignForm.role_id} onChange={(e) => setAssignForm({ ...assignForm, role_id: e.target.value })}>
                <option value="">Select Role</option>
                {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
              </select>
              <select
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
                value={assignForm.department_id}
                onChange={(e) => setAssignForm({ ...assignForm, department_id: e.target.value, sub_department_id: '' })}
              >
                <option value="">Select Department (optional)</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.department_name}</option>)}
              </select>
              <select
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
                value={assignForm.sub_department_id}
                onChange={(e) => setAssignForm({ ...assignForm, sub_department_id: e.target.value })}
              >
                <option value="">Select Sub-Department (optional)</option>
                {filteredSubDepartments.map((sd) => <option key={sd.id} value={sd.id}>{sd.sub_department_name}</option>)}
              </select>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setAssignDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Assign</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
